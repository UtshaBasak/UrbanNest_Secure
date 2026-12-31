import { useEffect, useState } from 'react';
import { getSignInOptions } from './api';

// Asked once per visit and shared by the forms
let request = null;

/** The optional services this site has switched on. Empty until the answer is here. */
export function useSignInOptions() {
  const [options, setOptions] = useState({});
  useEffect(() => {
    let gone = false;
    request ??= getSignInOptions().then((res) => res.data).catch(() => {
      request = null; // try again on the next page
      return {};
    });
    request.then((data) => { if (!gone) setOptions(data); });
    return () => { gone = true; };
  }, []);
  return options;
}
