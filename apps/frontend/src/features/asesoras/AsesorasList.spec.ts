import { beforeEach, describe, expect, it, vi } from 'vitest';
import { screen } from '@testing-library/vue';
import userEvent from '@testing-library/user-event';
import { ApiError } from '@/shared/http';
import { renderWithProviders } from '@/testing/render';
import AsesorasList from './AsesorasList.vue';

const api = vi.hoisted(() => ({ list: vi.fn() }));
vi.mock('./asesoras.api', () => ({ asesorasApi: api, PAGE_SIZE: 50 }));

const page = (pagina: number, total: number) => ({
  items: [
    {
      codigo: `A-${pagina}`,
      nombreCompleto: `Asesora ${pagina}`,
      celular: '•••••••098',
      estado: 'activa',
      categoria: 'Bronce',
    },
  ],
  pagina,
  tamano: 50,
  total,
});

describe('AsesorasList', () => {
  beforeEach(() => api.list.mockReset());

  it('muestra la página con su tabla accesible y pagina hacia adelante y atrás', async () => {
    api.list.mockImplementation((_zona: string, pagina: number) =>
      Promise.resolve(page(pagina, 120)),
    );
    const user = userEvent.setup();
    renderWithProviders(AsesorasList, { props: { zonaId: '117' } });

    expect(await screen.findByRole('cell', { name: 'A-1' })).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('Página 1 de 3 · 120 asesoras');
    expect(screen.getByRole('button', { name: 'Anterior' })).toBeDisabled();

    await user.click(screen.getByRole('button', { name: 'Siguiente' }));
    expect(await screen.findByRole('cell', { name: 'A-2' })).toBeInTheDocument();
    expect(api.list).toHaveBeenLastCalledWith('117', 2, expect.anything());
  });

  it('mientras carga muestra un skeleton anunciado como "Cargando"', async () => {
    let resolve: (value: unknown) => void = () => {};
    api.list.mockReturnValueOnce(new Promise((r) => (resolve = r)));
    renderWithProviders(AsesorasList, { props: { zonaId: '117' } });

    expect(await screen.findByRole('status')).toHaveTextContent('Cargando asesoras…');
    resolve(page(1, 1));
    expect(await screen.findByRole('cell', { name: 'A-1' })).toBeInTheDocument();
  });

  it('estado vacío', async () => {
    api.list.mockResolvedValue({ items: [], pagina: 1, tamano: 50, total: 0 });
    renderWithProviders(AsesorasList, { props: { zonaId: '204' } });
    expect(
      await screen.findByText('Todavía no hay asesoras activas en tu zona.'),
    ).toBeInTheDocument();
  });

  it('estado de error con reintento', async () => {
    api.list
      .mockRejectedValueOnce(new ApiError(0, 'SIN_CONEXION', 'x'))
      .mockResolvedValueOnce(page(1, 1));
    const user = userEvent.setup();
    renderWithProviders(AsesorasList, { props: { zonaId: '117' } });

    await user.click(await screen.findByRole('button', { name: 'Reintentar' }));
    expect(await screen.findByRole('cell', { name: 'A-1' })).toBeInTheDocument();
  });

  it('si el usuario no corresponde a la zona (403), ofrece volver a ingresar', async () => {
    // Vitest 5: un rechazo permanente (mockRejectedValue) se reporta como no manejado; se usa Once.
    api.list.mockRejectedValueOnce(new ApiError(403, 'ZONA_NO_AUTORIZADA', 'x'));
    const user = userEvent.setup();
    const { emitted } = renderWithProviders(AsesorasList, { props: { zonaId: '052' } });

    await user.click(await screen.findByRole('button', { name: 'Volver a ingresar' }));
    expect(emitted().sessionInvalid).toHaveLength(1);
  });
});
