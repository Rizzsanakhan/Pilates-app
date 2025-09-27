import React from 'react';
import { render, screen } from '@testing-library/react';
import App from './App';

test('renders Pilates Studio', () => {
  render(<App />);
  const studioElement = screen.getByText(/Pilates Studio/i);
  expect(studioElement).toBeInTheDocument();
});

test('renders Dashboard page content', () => {
  render(<App />);
  const dashboardHeading = screen.getByRole('heading', { name: /Dashboard/i });
  expect(dashboardHeading).toBeInTheDocument();
});
