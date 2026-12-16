import { beforeEach, describe, expect, it, vi } from 'vitest';
import { screen } from '@testing-library/vue';
import userEvent from '@testing-library/user-event';
import { ApiError } from '@/shared/http';
import { renderWithProviders } from '@/testing/render';
import RegistrationForm from './RegistrationForm.vue';

const api = vi.hoisted(() => ({ register: vi.fn(), list: vi.fn() }));
vi.mock('./asesoras.api', () => ({ asesorasApi: api }));

const props = { usuario: 'gerente052', zonaId: '052' };

async function fillValid() {
  const user = userEvent.setup();
  await user.type(screen.getByLabelText('Número de documento'), '1017654321');
  await user.type(screen.getByLabelText('Nombres'), 'Sara');
  await user.type(screen.getByLabelText('Apellidos'), 'Mejía Toro');
  await user.type(screen.getByLabelText('Fecha de nacimiento'), '1995-06-10');
  await user.type(screen.getByLabelText('Celular'), '3001234567');
  await user.selectOptions(screen.getByLabelText('Banco'), 'BANCOLOMBIA');
  await user.selectOptions(screen.getByLabelText('Tipo de cuenta'), 'AHORROS');
  await user.type(screen.getByLabelText('Número de cuenta'), '12345678901');
  await user.click(screen.getByLabelText(/autoriza expresamente/));
  return user;
}

describe('RegistrationForm', () => {
  beforeEach(() => {
    sessionStorage.clear();
    api.register.mockReset();
  });

  it('muestra los errores junto a cada campo y no envía', async () => {
    const user = userEvent.setup();
    renderWithProviders(RegistrationForm, { props });

    await user.click(screen.getByRole('button', { name: 'Inscribir' }));

    expect(screen.getByLabelText('Número de documento')).toHaveAccessibleDescription(
      'Para CC debe tener de 6 a 10 dígitos',
    );
    expect(screen.getByLabelText('Número de documento')).toHaveFocus();
    expect(screen.getByLabelText(/autoriza expresamente/)).toHaveAttribute('aria-invalid', 'true');
    expect(api.register).not.toHaveBeenCalled();
  });

  it('al inscribir muestra código y estado, borra el borrador y usa una clave nueva para la siguiente', async () => {
    api.register.mockResolvedValue({ codigo: 'A-0090019', estado: 'activa', categoria: 'Bronce' });
    renderWithProviders(RegistrationForm, { props });
    const user = await fillValid();

    await user.click(screen.getByRole('button', { name: 'Inscribir' }));

    await vi.waitFor(() =>
      expect(screen.getByRole('status')).toHaveTextContent(
        'Código A-0090019, estado activa, categoría Bronce',
      ),
    );
    const firstKey = api.register.mock.calls[0]?.[1] as string;
    const draft = JSON.parse(sessionStorage.getItem('aurora:draft:gerente052') ?? '{}') as {
      idempotencyKey: string;
      form: { numeroDocumento: string };
    };
    expect(draft.form.numeroDocumento).toBe('');
    expect(draft.idempotencyKey).not.toBe(firstKey);
  });

  it('sin conexión conserva lo escrito y el reintento usa la MISMA Idempotency-Key', async () => {
    api.register
      .mockRejectedValueOnce(new ApiError(0, 'SIN_CONEXION', 'x'))
      .mockResolvedValueOnce({ codigo: 'A-0090019', estado: 'activa', categoria: 'Bronce' });
    renderWithProviders(RegistrationForm, { props });
    const user = await fillValid();

    await user.click(screen.getByRole('button', { name: 'Inscribir' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Sin conexión. Tus datos están guardados',
    );
    expect(screen.getByLabelText('Número de documento')).toHaveValue('1017654321');

    await user.click(screen.getByRole('button', { name: 'Reintentar ahora' }));
    await vi.waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('A-0090019'));
    expect(api.register.mock.calls[0]?.[1]).toBe(api.register.mock.calls[1]?.[1]);
  });

  it('el borrador sobrevive a una recarga (se restaura del sessionStorage)', async () => {
    const first = renderWithProviders(RegistrationForm, { props });
    await userEvent.setup().type(screen.getByLabelText('Nombres'), 'Sara');
    first.unmount();

    renderWithProviders(RegistrationForm, { props });
    expect(screen.getByLabelText('Nombres')).toHaveValue('Sara');
  });

  it('un 409 se muestra en el campo de documento; un 400 del servidor, en cada campo', async () => {
    api.register
      .mockRejectedValueOnce(new ApiError(409, 'VINCULACION_VIGENTE', 'x'))
      .mockRejectedValueOnce(
        new ApiError(400, 'DATOS_INVALIDOS', 'x', [
          { campo: 'cuentaPago.numero', mensaje: 'Cuenta inválida (servidor)' },
        ]),
      );
    renderWithProviders(RegistrationForm, { props });
    const user = await fillValid();

    await user.click(screen.getByRole('button', { name: 'Inscribir' }));
    expect(
      await screen.findByText(
        'Esta persona ya tiene una vinculación activa o en pendiente de cartera.',
      ),
    ).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Inscribir' }));
    expect(await screen.findByText('Cuenta inválida (servidor)')).toBeInTheDocument();
    expect(screen.getByLabelText('Número de cuenta')).toHaveFocus();
  });

  it('si tras una caída la gerente corrige un dato, el siguiente envío usa una clave NUEVA', async () => {
    api.register
      .mockRejectedValueOnce(new ApiError(0, 'SIN_CONEXION', 'x'))
      .mockResolvedValueOnce({ codigo: 'A-0090019', estado: 'activa', categoria: 'Bronce' });
    renderWithProviders(RegistrationForm, { props });
    const user = await fillValid();

    await user.click(screen.getByRole('button', { name: 'Inscribir' }));
    await screen.findByRole('alert');
    await user.type(screen.getByLabelText('Nombres'), 'h'); // corrige un dato
    await user.click(screen.getByRole('button', { name: 'Inscribir' }));

    await vi.waitFor(() => expect(screen.getByRole('status')).not.toBeEmptyDOMElement());
    expect(api.register.mock.calls[0]?.[1]).not.toBe(api.register.mock.calls[1]?.[1]);
  });

  it('IDEMPOTENCY_KEY_REUTILIZADA no se confunde con una vinculación vigente: explica y genera clave nueva', async () => {
    api.register.mockRejectedValueOnce(new ApiError(409, 'IDEMPOTENCY_KEY_REUTILIZADA', 'x'));
    renderWithProviders(RegistrationForm, { props });
    const user = await fillValid();

    await user.click(screen.getByRole('button', { name: 'Inscribir' }));

    expect(
      await screen.findByText(/Los datos cambiaron después de un envío interrumpido/),
    ).toBeInTheDocument();
    expect(screen.queryByText(/ya tiene una vinculación/)).not.toBeInTheDocument();
    const draft = JSON.parse(sessionStorage.getItem('aurora:draft:gerente052') ?? '{}') as {
      idempotencyKey: string;
    };
    expect(draft.idempotencyKey).not.toBe(api.register.mock.calls[0]?.[1]);
  });

  it('un 403 no cierra la sesión ni borra lo escrito', async () => {
    api.register.mockRejectedValueOnce(new ApiError(403, 'ZONA_NO_AUTORIZADA', 'x'));
    const { emitted } = renderWithProviders(RegistrationForm, { props });
    const user = await fillValid();

    await user.click(screen.getByRole('button', { name: 'Inscribir' }));

    expect(await screen.findByText(/no corresponde a la zona 052/)).toBeInTheDocument();
    expect(emitted().sessionInvalid).toBeUndefined();
    expect(screen.getByLabelText('Número de documento')).toHaveValue('1017654321');
  });
});
