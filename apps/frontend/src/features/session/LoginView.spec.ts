import { describe, expect, it } from 'vitest';
import { screen } from '@testing-library/vue';
import userEvent from '@testing-library/user-event';
import { renderWithProviders } from '@/testing/render';
import LoginView from './LoginView.vue';

describe('LoginView', () => {
  it('valida usuario y zona con errores accesibles y enfoca el primero', async () => {
    const user = userEvent.setup();
    const { emitted } = renderWithProviders(LoginView);

    await user.click(screen.getByRole('button', { name: 'Ingresar' }));

    expect(screen.getByLabelText('Usuario')).toHaveAccessibleDescription('Ingresa tu usuario');
    expect(screen.getByLabelText('Zona')).toHaveAccessibleDescription(
      'La zona tiene 3 dígitos (ej. 117)',
    );
    expect(screen.getByLabelText('Usuario')).toHaveFocus();
    expect(emitted().login).toBeUndefined();
  });

  it('emite la sesión con los datos sin espacios', async () => {
    const user = userEvent.setup();
    const { emitted } = renderWithProviders(LoginView);

    await user.type(screen.getByLabelText('Usuario'), ' gerente117 ');
    await user.type(screen.getByLabelText('Zona'), '117');
    await user.click(screen.getByRole('button', { name: 'Ingresar' }));

    expect(emitted().login).toEqual([[{ usuario: 'gerente117', zonaId: '117' }]]);
  });
});
