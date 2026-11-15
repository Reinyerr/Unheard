import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, expect, it, vi } from 'vitest';
import LiveInvestigate from './LiveInvestigate';

let language = 'english';
vi.mock('../../state/selection', () => ({ useSelection: () => ({ selection: { language_id: language } }) }));
const stop = vi.fn();
const getUserMedia = vi.fn();
class Recorder {
  static isTypeSupported() { return true; }
  state = 'inactive';
  ondataavailable?: (e: { data: Blob }) => void;
  onstop?: () => void;
  start() { this.state = 'recording'; }
  stop() {
    this.state = 'inactive';
    const blob = new Blob(['fixture'], { type: 'audio/webm' });
    blob.arrayBuffer = async () => new TextEncoder().encode('fixture').buffer;
    this.ondataavailable?.({ data: blob }); this.onstop?.();
  }
}
beforeEach(() => {
  language = 'english'; stop.mockClear(); getUserMedia.mockReset();
  getUserMedia.mockResolvedValue({ getTracks: () => [{ stop }] });
  Object.defineProperty(navigator, 'mediaDevices', { configurable: true, value: { getUserMedia } });
  vi.stubGlobal('MediaRecorder', Recorder);
  URL.createObjectURL = vi.fn(() => 'blob:recording'); URL.revokeObjectURL = vi.fn();
  vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('offline')));
});

it('requires consent, records locally, and stops tracks on navigation', async () => {
  const { rerender } = render(<LiveInvestigate active />);
  expect(screen.getByRole('button', { name: 'Start recording' })).toBeDisabled();
  fireEvent.click(screen.getByRole('checkbox'));
  fireEvent.click(screen.getByRole('button', { name: 'Start recording' }));
  await screen.findByRole('button', { name: 'Stop recording' });
  expect(fetch).not.toHaveBeenCalled();
  rerender(<LiveInvestigate active={false} />);
  expect(stop).toHaveBeenCalled();
  expect(screen.queryByLabelText('Your recording')).not.toBeInTheDocument();
});

it('discards late microphone permission and clears reference on language change', async () => {
  let resolve!: (value: unknown) => void;
  getUserMedia.mockReturnValue(new Promise(r => { resolve = r; }));
  const { rerender } = render(<LiveInvestigate active />);
  fireEvent.change(screen.getByLabelText('What did you say?'), { target: { value: 'hello' } });
  fireEvent.click(screen.getByRole('checkbox'));
  fireEvent.click(screen.getByRole('button', { name: 'Start recording' }));
  language = 'urdu'; rerender(<LiveInvestigate active />);
  await act(async () => resolve({ getTracks: () => [{ stop }] }));
  expect(stop).toHaveBeenCalled();
  expect(screen.getByLabelText('What did you say?')).toHaveValue('');
  expect(screen.getByRole('checkbox')).not.toBeChecked();
});

it('handles microphone denial without inventing results', async () => {
  getUserMedia.mockRejectedValue(new Error('denied'));
  render(<LiveInvestigate active />);
  fireEvent.click(screen.getByRole('checkbox'));
  fireEvent.click(screen.getByRole('button', { name: 'Start recording' }));
  await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('Microphone access failed'));
  expect(screen.queryByLabelText('Live comparison')).not.toBeInTheDocument();
  expect(fetch).not.toHaveBeenCalled();
});
