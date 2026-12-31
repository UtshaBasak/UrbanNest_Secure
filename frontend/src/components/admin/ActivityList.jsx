import React, { useEffect, useState } from 'react';
import { getAdminActivity } from '../../utils/api';
import { activityText } from '../../utils/activityText';

/** The latest things administrators did. */
const ActivityList = () => {
  const [entries, setEntries] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let gone = false;
    getAdminActivity({ limit: 100 })
      .then(({ data }) => { if (!gone) setEntries(data.activity); })
      .catch((err) => { if (!gone) setError(err.message); });
    return () => { gone = true; };
  }, []);

  return (
    <div className="bg-white dark:bg-gray-800 shadow-md rounded-lg p-6">
      <h3 className="text-lg font-medium text-gray-900 dark:text-white">Activity log</h3>
      <p className="mb-4 text-sm text-gray-500 dark:text-gray-400">What administrators did, newest first. Kept for a year.</p>
      {error && <p role="alert" className="text-red-600 dark:text-red-400">{error}</p>}
      {!entries && !error && <p className="text-gray-500 dark:text-gray-400">Loading...</p>}
      {entries?.length === 0 && <p className="text-gray-500 dark:text-gray-400">Nothing yet.</p>}
      <ul className="divide-y divide-gray-200 dark:divide-gray-700">
        {entries?.map((entry) => (
          <li key={entry._id} className="py-3 flex flex-wrap justify-between gap-2 text-sm">
            <span className="text-gray-900 dark:text-white">{activityText(entry)}</span>
            <time dateTime={entry.createdAt} className="text-gray-500 dark:text-gray-400">{new Date(entry.createdAt).toLocaleString()}</time>
          </li>
        ))}
      </ul>
    </div>
  );
};

export default ActivityList;
