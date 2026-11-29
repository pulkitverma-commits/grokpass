/* eslint-disable @typescript-eslint/no-require-imports -- jest.mock factories use the shared seams */
import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import SentSecretsScreen from '../secrets';
import { resetRouter, router } from '../../test/expo-router-mock';
import { renderScreen } from '../../test/render';

jest.mock('expo-router', () => require('../../test/expo-router-mock'));
jest.mock('@/lib/chat', () => require('../../test/chat-mock').chatMock);
jest.mock('@/lib/secretHistory', () => ({ listSentSecrets: jest.fn(), burnSentSecret: jest.fn() }));
jest.mock('react-native-safe-area-context', () => require('react-native-safe-area-context/jest/mock').default);

const history = jest.requireMock('@/lib/secretHistory') as {
  listSentSecrets: jest.Mock;
  burnSentSecret: jest.Mock;
};

const ACTIVE = {
  id: 'secret-active', kind: 'text' as const, size: null, recipient: 'finance@example.com', shareLocation: false,
  createdAt: '2026-11-28T12:00:00.000Z', expiresAt: '2026-12-01T12:00:00.000Z', openedAt: null, lastOpenedAt: null,
  viewsUsed: 0, maxViews: 1, burnedAt: null, openCity: null, openRegion: null, openCountry: null, openArea: null, openSource: null,
  status: 'active' as const,
};
const EXPIRED = { ...ACTIVE, id: 'secret-expired', recipient: null, status: 'expired' as const, expiresAt: '2026-11-01T12:00:00.000Z' };
const BURNED = { ...ACTIVE, id: 'secret-burned', status: 'burned' as const, burnedAt: '2026-11-28T13:00:00.000Z' };

beforeEach(() => {
  resetRouter();
  history.listSentSecrets.mockReset();
  history.burnSentSecret.mockReset().mockResolvedValue(undefined);
});

test('shows sender history with explicit active, expired and revoked states', async () => {
  history.listSentSecrets.mockResolvedValue([ACTIVE, EXPIRED, BURNED]);
  await renderScreen(<SentSecretsScreen />);
  expect(await screen.findByTestId('secrets.row.secret-active')).toBeTruthy();
  expect(screen.getByTestId('secrets.status.secret-active').props.accessibilityLabel).toBe('Active');
  expect(screen.getByTestId('secrets.status.secret-expired').props.accessibilityLabel).toBe('Expired');
  expect(screen.getByTestId('secrets.status.secret-burned').props.accessibilityLabel).toBe('Revoked');
  expect(screen.getAllByText('finance@example.com').length).toBeGreaterThan(0);
});

test('revoke confirms and updates the live row without exposing secret content', async () => {
  history.listSentSecrets.mockResolvedValue([ACTIVE]);
  await renderScreen(<SentSecretsScreen />);
  await fireEvent.press(await screen.findByTestId('secrets.row.secret-active'));
  await fireEvent.press(screen.getByTestId('secrets.revoke'));
  expect(screen.getByText(/Revoking permanently disables this link/)).toBeTruthy();
  await fireEvent.press(screen.getByTestId('secrets.revoke.confirm'));
  await waitFor(() => expect(history.burnSentSecret).toHaveBeenCalledWith('secret-active'));
  expect(screen.getByTestId('secrets.status.secret-active').props.accessibilityLabel).toBe('Revoked');
  expect(screen.queryByText(/ciphertext|decryption key/i)).toBeNull();
});

test('empty history routes to the secret composer', async () => {
  history.listSentSecrets.mockResolvedValue([]);
  await renderScreen(<SentSecretsScreen />);
  await fireEvent.press(await screen.findByTestId('secrets.create'));
  expect(router.push).toHaveBeenCalledWith('/secret');
});
