import { maskPhone } from './asesora-summary';

describe('maskPhone', () => {
  it('deja visibles solo los 3 últimos dígitos', () => {
    expect(maskPhone('3226670098')).toBe('•••••••098');
    expect(maskPhone('12')).toBe('12');
  });
});
