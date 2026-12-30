import React from 'react';
import { initials } from '../utils/initials';

/** A user's photo, or their initials drawn in the page. */
const Avatar = ({ user, colorClass }) => (user.profileImage ? (
  <img className="h-10 w-10 rounded-full object-cover" src={user.profileImage} alt={user.name} />
) : (
  <div
    role="img"
    aria-label={user.name}
    className={`h-10 w-10 rounded-full flex items-center justify-center text-sm text-white ${colorClass}`}
  >
    {initials(user.name)}
  </div>
));

export default Avatar;
