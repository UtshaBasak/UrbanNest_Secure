import React, { useEffect, useRef, useState } from 'react';
import { useTheme } from '../context/ThemeContext';
import { loadTurnstile } from '../utils/turnstile';

/** Cloudflare's widget. utils/useBotCheck.jsx puts it in a form. */
const BotCheck = ({ siteKey, onToken }) => {
  const box = useRef(null);
  const { isDark } = useTheme();
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let api;
    let id;
    let gone = false;
    loadTurnstile()
      .then((turnstile) => {
        if (gone) return;
        api = turnstile;
        id = api.render(box.current, {
          sitekey: siteKey,
          theme: isDark ? 'dark' : 'light',
          size: 'flexible',
          'response-field': false,
          callback: (token) => { setFailed(false); onToken(token); },
          'expired-callback': () => onToken(''),
          'error-callback': () => {
            onToken('');
            setFailed(true);
            return true; // handled here; the widget tries again by itself
          }
        });
      })
      .catch(() => { if (!gone) setFailed(true); });
    return () => {
      gone = true;
      if (id) api.remove(id);
      onToken('');
    };
  }, [siteKey, isDark, onToken]);

  return (
    <div>
      <div ref={box} className="min-h-[65px]" />
      {failed && (
        <p role="alert" className="text-sm text-red-600 dark:text-red-400">
          The security check could not load. Check your connection, or allow challenges.cloudflare.com in
          your ad blocker, then reload the page.
        </p>
      )}
    </div>
  );
};

export default BotCheck;
