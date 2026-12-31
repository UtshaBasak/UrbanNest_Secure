const SENTENCES = {
  user_on: ({ who }) => `switched on the account of ${who}`,
  user_off: ({ who }) => `switched off the account of ${who}`,
  user_deleted: () => 'deleted an account',
  listing_deleted: () => 'deleted a listing',
  review_deleted: () => 'deleted a review',
  announcement_sent: ({ count }) => `sent an announcement to ${count} ${count === 1 ? 'person' : 'people'}`
};

/** One entry of the activity log as a sentence. */
export function activityText({ action, actorName, targetName, count }) {
  const sentence = SENTENCES[action] || (() => `did ${action.replaceAll('_', ' ')}`);
  return `${actorName || 'A former administrator'} ${sentence({ who: targetName || 'a deleted member', count })}`;
}
