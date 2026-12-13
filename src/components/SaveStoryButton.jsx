'use client';

import React from 'react';
import { useRootShelf } from '../context/RootShelfContext';
import { BookmarkIcon } from './Icons';

export function SaveStoryButton({
  story,
  variant = 'button', // 'button' | 'icon'
  className = '',
  onError = null,
  onSuccess = null,
}) {
  const {
    isAuthenticated,
    isFavorite,
    toggleFavorite,
    pendingFavoriteIds,
    setShowAuthPrompt,
  } = useRootShelf();

  if (!story?.id) return null;

  const storyIdStr = String(story.id);
  const isSaved = isAuthenticated && isFavorite(storyIdStr);
  const isPending = pendingFavoriteIds.includes(storyIdStr);

  const handleClick = async (e) => {
    e.preventDefault();
    e.stopPropagation();

    if (isPending) return;

    if (!isAuthenticated) {
      setShowAuthPrompt(true);
      return;
    }

    if (onError) onError(null);
    const res = await toggleFavorite(storyIdStr);
    if (!res?.success) {
      if (res?.requiresAuth) {
        setShowAuthPrompt(true);
        return;
      }
      if (res?.error && onError) {
        onError(res.error);
      }
      return;
    }

    if (onSuccess) {
      onSuccess(res);
    }
  };

  if (variant === 'icon') {
    const label = !isAuthenticated
      ? `Iniciá sesión para guardar "${story.title || 'esta historia'}"`
      : isSaved
      ? `Quitar "${story.title || 'esta historia'}" de Libros leídos`
      : `Guardar "${story.title || 'esta historia'}" en Libros leídos`;

    return (
      <button
        type="button"
        onClick={handleClick}
        disabled={isPending}
        aria-label={label}
        aria-pressed={isSaved}
        title={label}
        className={`w-8 h-8 rounded-md flex items-center justify-center border transition-colors shadow-xs cursor-pointer disabled:opacity-60 disabled:cursor-wait focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F9B233] ${
          isSaved
            ? 'bg-[#F9B233] hover:bg-[#e5a124] text-[#134038] border-[#d69620]'
            : 'bg-white/95 hover:bg-white text-gray-800 hover:text-[#A3195B] border-gray-300'
        } ${className}`}
      >
        <BookmarkIcon className="w-4 h-4" filled={isSaved} />
      </button>
    );
  }

  const buttonTitle = !isAuthenticated
    ? 'Iniciá sesión para guardar esta historia en Libros leídos'
    : isSaved
    ? 'Guardado en Libros leídos (clic para quitar)'
    : 'Guardar en Libros leídos';

  return (
    <button
      type="button"
      onClick={handleClick}
      disabled={isPending}
      aria-pressed={isSaved}
      title={buttonTitle}
      className={`px-3.5 py-2 rounded-lg text-xs font-semibold tracking-wide border flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-60 disabled:cursor-wait focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F9B233] ${
        isSaved
          ? 'bg-[#F9B233] hover:bg-[#e5a124] text-[#134038] border-[#d69620]'
          : 'bg-white hover:bg-[#134038] text-[#134038] hover:text-white border-[#134038]'
      } ${className}`}
    >
      <BookmarkIcon className="w-4 h-4 shrink-0" filled={isSaved} />
      <span>{isPending ? 'Guardando...' : isSaved ? 'Guardado' : 'Guardar'}</span>
    </button>
  );
}
