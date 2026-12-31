import React, { useEffect, useState } from 'react';
import { ArrowUp } from 'lucide-react';

const FAR = 1200;

/** Appears on a long page, once somebody is far down it. */
const BackToTop = () => {
  const [shown, setShown] = useState(false);
  useEffect(() => {
    const look = () => setShown(window.scrollY > FAR);
    window.addEventListener('scroll', look, { passive: true });
    return () => window.removeEventListener('scroll', look);
  }, []);
  if (!shown) return null;
  return (
    <button
      type="button"
      aria-label="Back to the top"
      onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
      className="fixed bottom-5 left-5 z-30 p-3 rounded-full border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-800 text-neutral-700 dark:text-neutral-200 shadow-lg hover:bg-neutral-100 dark:hover:bg-neutral-700"
    >
      <ArrowUp className="w-5 h-5" />
    </button>
  );
};

export default BackToTop;
