import { beforeEach, describe, expect, it, vi } from 'vitest';
import { QueryClient } from '@tanstack/vue-query';
import * as http from '@/shared/http';
import { createSessionStore } from './session';

describe('sesión de la gerente', () => {
  beforeEach(() => {
    sessionStorage.clear();
    localStorage.clear();
  });

  it('login guarda la sesión en sessionStorage y la restaura al recargar', () => {
    const store = createSessionStore(new QueryClient());
    store.login({ usuario: 'gerente117', zonaId: '117' });

    expect(createSessionStore(new QueryClient()).session.value).toEqual({
      usuario: 'gerente117',
      zonaId: '117',
    });
  });

  it('cerrar sesión borra sesión, borradores, caché y la cabecera: la tableta queda limpia', () => {
    const setGerente = vi.spyOn(http, 'setGerente');
    const queryClient = new QueryClient();
    queryClient.setQueryData(['asesoras'], [{ codigo: 'A-1' }]);
    const store = createSessionStore(queryClient);
    store.login({ usuario: 'gerente117', zonaId: '117' });
    sessionStorage.setItem('aurora:draft:gerente117', '{"numeroDocumento":"123"}');
    localStorage.setItem('aurora:algo', 'x');
    sessionStorage.setItem('otra-app', 'se conserva');

    store.logout();

    expect(store.session.value).toBeNull();
    expect(Object.keys(sessionStorage)).toEqual(['otra-app']);
    expect(Object.keys(localStorage)).toEqual([]);
    expect(queryClient.getQueryData(['asesoras'])).toBeUndefined();
    expect(setGerente).toHaveBeenLastCalledWith(null);
  });

  it('una sesión corrupta en el almacenamiento se ignora', () => {
    sessionStorage.setItem('aurora:session', '{no-json');
    expect(createSessionStore(new QueryClient()).session.value).toBeNull();
  });
});
