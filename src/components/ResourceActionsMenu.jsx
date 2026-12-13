'use client';

import React, { useState, useRef, useEffect } from 'react';
import Link from 'next/link';

export function ResourceActionsMenu({
  editHref = null,
  editLabel = 'Editar',
  onEdit = null,
  secondaryHref = null,
  secondaryLabel = '',
  canDelete = false,
  disabledDeleteLabel = 'Ejemplo compartido (no eliminable)',
  onDelete,
  buttonClassName = 'w-7 h-7 rounded-md bg-white/90 hover:bg-white text-gray-800 border border-gray-300 shadow-xs',
  ariaLabel = 'Más opciones',
}) {
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef(null);

  useEffect(() => {
    if (!isOpen) return;

    const handleClickOutside = (e) => {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setIsOpen(false);
      }
    };

    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        setIsOpen(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen]);

  const stopEvent = (e) => {
    e.preventDefault();
    e.stopPropagation();
  };

  return (
    <div ref={containerRef} className="relative inline-block text-left">
      <button
        type="button"
        onClick={(e) => {
          stopEvent(e);
          setIsOpen((prev) => !prev);
        }}
        className={`flex items-center justify-center transition-colors cursor-pointer ${buttonClassName}`}
        aria-label={ariaLabel}
        aria-expanded={isOpen}
        title={ariaLabel}
      >
        <svg
          viewBox="0 0 24 24"
          fill="currentColor"
          className="w-4 h-4"
          aria-hidden="true"
        >
          <circle cx="12" cy="5" r="2" />
          <circle cx="12" cy="12" r="2" />
          <circle cx="12" cy="19" r="2" />
        </svg>
      </button>

      {isOpen && (
        <div
          onClick={stopEvent}
          className="absolute right-0 mt-1.5 w-52 rounded-lg bg-white border border-gray-300 shadow-xl z-40 py-1 divide-y divide-gray-100 overflow-hidden"
        >
          <div className="py-0.5">
            {editHref && (
              <Link
                href={editHref}
                onClick={() => setIsOpen(false)}
                className="block w-full text-left px-3 py-2 text-xs font-semibold text-gray-800 hover:bg-gray-100 hover:text-[#134038] transition-colors"
              >
                {editLabel}
              </Link>
            )}
            {!editHref && onEdit && (
              <button
                type="button"
                onClick={(e) => {
                  stopEvent(e);
                  setIsOpen(false);
                  onEdit();
                }}
                className="block w-full text-left px-3 py-2 text-xs font-semibold text-gray-800 hover:bg-gray-100 hover:text-[#134038] transition-colors cursor-pointer"
              >
                {editLabel}
              </button>
            )}
            {secondaryHref && secondaryLabel && (
              <Link
                href={secondaryHref}
                onClick={() => setIsOpen(false)}
                className="block w-full text-left px-3 py-2 text-xs font-semibold text-gray-800 hover:bg-gray-100 hover:text-[#134038] transition-colors"
              >
                {secondaryLabel}
              </Link>
            )}
          </div>

          <div className="py-0.5">
            {canDelete ? (
              <button
                type="button"
                onClick={(e) => {
                  stopEvent(e);
                  setIsOpen(false);
                  if (onDelete) onDelete();
                }}
                className="w-full text-left px-3 py-2 text-xs font-bold text-red-700 hover:bg-red-50 transition-colors flex items-center gap-2 cursor-pointer"
              >
                <svg
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  className="w-3.5 h-3.5 shrink-0"
                  aria-hidden="true"
                >
                  <polyline points="3 6 5 6 21 6" />
                  <path d="M19 6l-1 14H6L5 6" />
                  <path d="M10 11v6" />
                  <path d="M14 11v6" />
                  <path d="M9 6V4h6v2" />
                </svg>
                <span>Eliminar</span>
              </button>
            ) : (
              <div className="px-3 py-2 text-[11px] text-gray-500">
                {disabledDeleteLabel}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
