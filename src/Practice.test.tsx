import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { PracticePanel } from './Practice';

describe('окно упражнений', () => {
  it('показывает анимированный пример и новые блоки', async () => {
    const user = userEvent.setup();
    render(<PracticePanel />);
    expect(screen.getByRole('heading', { name: 'Дыхание' })).toBeInTheDocument();
    expect(screen.getByLabelText(/Пример:/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Пауза' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Язык' }));
    expect(screen.getByRole('heading', { name: 'Язык' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Лопатка: широкий язык лежит на нижней губе' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Дальше' }));
    expect(screen.getByLabelText('Пример: Иголочка: узкий язык тянется вперёд')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Пауза' }));
    expect(screen.getByRole('button', { name: 'Показать пример' })).toBeInTheDocument();
  });
});
