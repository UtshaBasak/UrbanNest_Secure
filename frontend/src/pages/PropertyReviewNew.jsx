import React, { useEffect, useState } from 'react';
import { useNavigate, useParams, Link } from 'react-router-dom';
import { Star, ArrowLeft } from 'lucide-react';
import { canReviewProperty, createReview, getProperty } from '../utils/api';
import { useAuth } from '../context/AuthContext';

const PropertyReviewNew = () => {
  const { id } = useParams(); // property id
  const navigate = useNavigate();
  const { user } = useAuth();
  const userId = user?._id || user?.id;
  const userRole = user?.role;

  const [eligible, setEligible] = useState(false);
  const [checking, setChecking] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [property, setProperty] = useState(null);
  const [alreadyReviewed, setAlreadyReviewed] = useState(false);

  const [rating, setRating] = useState(5);
  const [hoverRating, setHoverRating] = useState(0);
  const [comment, setComment] = useState('');

  useEffect(() => {
    const init = async () => {
      try {
        setChecking(true);
        setError('');
        setAlreadyReviewed(false);
        // Must be logged-in tenant
        if (!userId || userRole !== 'tenant') {
          setEligible(false);
          setError('Only tenants can review properties.');
          return;
        }
        const [eligRes, propRes] = await Promise.all([
          canReviewProperty(id),
          getProperty(id)
        ]);
        setProperty(propRes?.data?.property || null);
        const reviewed = !!(eligRes?.data?.alreadyReviewed || eligRes?.data?.hasReviewed);
        const allowed = !!eligRes?.data?.canReview && !reviewed;
        setEligible(allowed);
        if (reviewed) {
          setAlreadyReviewed(true);
          setError('You have already reviewed this property.');
        } else if (!allowed) {
          setError('You are not eligible to review this property. You must have completed at least one booking.');
        }
      } catch (e) {
        setEligible(false);
        setError(e?.message || 'Failed to verify eligibility');
      } finally {
        setChecking(false);
      }
    };
    if (id) void init();
  }, [id, userId, userRole]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!eligible) return;
    
    // Client-side validation
    if (comment.trim().length < 10) {
      setError('Review comment must be at least 10 characters long.');
      return;
    }
    
    if (comment.trim().length > 500) {
      setError('Review comment must not exceed 500 characters.');
      return;
    }
    
    try {
      setSubmitting(true);
      setError(''); // Clear any previous errors
      await createReview({ property: id, rating: Number(rating), comment: comment.trim() });
      // Redirect to the property's reviews page
      navigate(`/properties/${id}/reviews`);
    } catch (e) {
      if (/already reviewed/i.test(e?.message || '')) {
        setAlreadyReviewed(true);
        setEligible(false);
        setError('You have already reviewed this property.');
      } else {
        setError(e?.message || 'Failed to submit review');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const renderStars = (value) => {
    return [1,2,3,4,5].map((v) => (
      <button
        key={v}
        type="button"
        onMouseEnter={() => setHoverRating(v)}
        onMouseLeave={() => setHoverRating(0)}
        onClick={() => setRating(v)}
        className="p-1"
        aria-label={`Rate ${v} star${v>1?'s':''}`}
      >
        <Star className={(hoverRating || rating) >= v ? 'h-6 w-6 text-yellow-400 fill-current' : 'h-6 w-6 text-neutral-400'} />
      </button>
    ));
  };

  if (checking) {
    return (
      <div className="min-h-screen bg-neutral-50 dark:bg-neutral-900 py-8">
        <div className="max-w-3xl mx-auto px-4">
          <div className="h-6 w-40 bg-neutral-200 dark:bg-neutral-700 rounded-sm mb-4 animate-pulse" />
          <div className="h-64 bg-neutral-200 dark:bg-neutral-700 rounded-sm animate-pulse" />
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-neutral-50 dark:bg-neutral-900 py-8">
      <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between mb-6">
          <button
            onClick={() => navigate(-1)}
            className="inline-flex items-center text-neutral-600 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-white"
          >
            <ArrowLeft className="h-4 w-4 mr-2" /> Back
          </button>
          <Link
            to={`/properties/${id}/reviews`}
            className="text-cyan-600 dark:text-cyan-400 hover:underline"
          >
            View all reviews
          </Link>
        </div>

        <div className="bg-white dark:bg-neutral-800 rounded-lg shadow-md p-6">
          <h1 className="text-2xl font-semibold text-neutral-900 dark:text-white mb-1">Review Property</h1>
          <p className="text-sm text-neutral-600 dark:text-neutral-400 mb-6">
            {property?.title ? `Share your experience about "${property.title}"` : 'Share your experience'}
          </p>

          {!eligible && (
            <div className="p-4 rounded-md bg-yellow-100 text-yellow-800 dark:bg-yellow-900 dark:text-yellow-200 mb-6">
              {error || 'You are not eligible to review this property.'}
            </div>
          )}

          {eligible && error && (
            <div className="p-4 rounded-md bg-red-100 text-red-800 dark:bg-red-900 dark:text-red-200 mb-6">
              {error}
            </div>
          )}

          {alreadyReviewed ? (
            <Link
              to={`/properties/${id}/reviews`}
              className="inline-flex items-center px-4 py-2 bg-cyan-600 hover:bg-cyan-700 text-white font-medium rounded-lg transition-colors"
            >
              See your review
            </Link>
          ) : (
          <form onSubmit={handleSubmit} className="space-y-6">
            <div>
              <label className="block text-sm font-medium text-neutral-700 dark:text-neutral-300 mb-2">
                Your rating
              </label>
              <div className="flex items-center gap-1">
                {renderStars(rating)}
                <span className="ml-2 text-sm text-neutral-600 dark:text-neutral-400">{rating} / 5</span>
              </div>
            </div>

            <div>
              <label className="block text-sm font-medium text-neutral-700 dark:text-neutral-300 mb-2">
                Your review <span className="text-red-500">*</span>
              </label>
              <textarea
                value={comment}
                onChange={(e) => setComment(e.target.value)}
                rows={5}
                placeholder="What did you like or dislike? Any tips for future tenants? (minimum 10 characters)"
                className="w-full px-3 py-2 border border-neutral-300 dark:border-neutral-600 rounded-lg bg-white dark:bg-neutral-700 text-neutral-900 dark:text-white focus:ring-2 focus:ring-cyan-500 focus:border-transparent resize-none"
                required
                minLength={10}
                maxLength={500}
              />
              <div className="text-xs text-neutral-500 dark:text-neutral-400 mt-1">
                {comment.length}/500 characters (minimum 10 required)
              </div>
            </div>

            <div className="flex gap-3">
              <button
                type="button"
                onClick={() => navigate(`/properties/${id}`)}
                className="flex-1 px-4 py-2 border border-neutral-300 dark:border-neutral-600 text-neutral-700 dark:text-neutral-300 rounded-lg hover:bg-neutral-50 dark:hover:bg-neutral-700 transition-colors"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={!eligible || submitting || comment.trim().length < 10 || comment.trim().length > 500}
                className="flex-1 bg-cyan-600 hover:bg-cyan-700 disabled:bg-cyan-400 text-white font-medium py-2 px-4 rounded-lg transition-colors"
              >
                {submitting ? 'Submitting...' : 'Submit Review'}
              </button>
            </div>
          </form>
          )}
        </div>
      </div>
    </div>
  );
};

export default PropertyReviewNew;
