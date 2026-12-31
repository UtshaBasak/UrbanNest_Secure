import React, { useState } from 'react';
import BotCheck from '../components/BotCheck';
import { useSignInOptions } from './useSignInOptions';

/**
 * The bot check of a form, on sites that have it set up. Put `widget` above the
 * button, keep the button off while `waiting`, and send `token` along. A token
 * works only once, so call `again` after every request.
 */
export function useBotCheck() {
  const { turnstile: siteKey } = useSignInOptions();
  const [token, setToken] = useState('');
  const [round, setRound] = useState(0);
  return {
    token: token || undefined,
    waiting: Boolean(siteKey) && !token,
    again: () => setRound((number) => number + 1),
    widget: siteKey ? <BotCheck key={round} siteKey={siteKey} onToken={setToken} /> : null
  };
}
