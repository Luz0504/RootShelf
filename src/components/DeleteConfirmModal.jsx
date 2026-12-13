'use client';

import React, { useEffect } from 'react';

const RESOURCE_TITLES = {
  historia: 'Eliminar historia',
  personaje: 'Eliminar personaje',
  lugar: 'Eliminar lugar',
  objeto: 'Eliminar objeto',
};

export function DeleteConfirmModal({
  isOpen,
  resourceType = 'historia',
  resourceName = '',
  chapterCount = 0,
  linkedStories = [],
  isDeleting = false,
  error = null,
  onConfirm,
  onCancel,
}) {
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e) => {
      if (e.key === 'Escape' && !isDeleting && onCancel) {
        onCancel();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, isDeleting, onCancel]);

  if (!isOpen) return null;

  const title = RESOURCE_TITLES[resourceType] || 'Confirmar eliminación';
  const displayName = resourceName?.trim() || `este ${resourceType}`;
  const validLinkedStories = Array.isArray(linkedStories) ? linkedStories : [];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4"
      onClick={() => {
        if (!isDeleting && onCancel) onCancel();
      }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="delete-modal-title"
    >
      <div
        className="bg-white max-w-md w-full rounded-[10px] border-2 border-[#A3195B] p-6 space-y-4 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3 border-b border-gray-200 pb-3">
          <div>
            <span className="text-[10px] font-bold uppercase tracking-widest text-[#A3195B]">
              Confirmar acción
            </span>
            <h3 id="delete-modal-title" className="text-lg font-bold text-gray-900">
              {title}
            </h3>
          </div>
          <button
            type="button"
            disabled={isDeleting}
            onClick={onCancel}
            className="rounded-md text-gray-400 hover:text-gray-800 disabled:opacity-40 font-bold text-lg leading-none cursor-pointer p-1"
            aria-label="Cerrar diálogo"
          >
            ✕
          </button>
        </div>

        <div className="space-y-3 text-sm text-gray-700 leading-relaxed">
          <p>
            ¿Estás seguro de que querés eliminar{' '}
            <strong className="text-gray-950">&ldquo;{displayName}&rdquo;</strong>? Esta acción es permanente y no se puede deshacer.
          </p>

          {resourceType === 'historia' && (
            <div className="rounded-lg bg-gray-50 border-l-4 border-[#134038] p-3 text-xs text-gray-700 space-y-1">
              {chapterCount > 0 ? (
                <p>
                  Se eliminarán también sus{' '}
                  <strong>
                    {chapterCount} {chapterCount === 1 ? 'capítulo' : 'capítulos'}
                  </strong>{' '}
                  y sus datos de lectura asociados.
                </p>
              ) : (
                <p>Se eliminará la historia de tu biblioteca de forma permanente.</p>
              )}
              <p className="text-gray-600">
                Tus personajes, lugares y objetos se conservarán en tu taller.
              </p>
            </div>
          )}

          {resourceType !== 'historia' && validLinkedStories.length > 0 && (
            <div className="rounded-lg bg-amber-50 border-l-4 border-[#F9B233] p-3 text-xs text-gray-800 space-y-1.5">
              {validLinkedStories.length > 1 ? (
                <>
                  <p className="font-bold text-gray-900">
                    Este {resourceType} está asociado a {validLinkedStories.length} historias:
                  </p>
                  <ul className="list-disc pl-4 space-y-0.5 font-medium text-gray-900 max-h-28 overflow-y-auto">
                    {validLinkedStories.map((st) => (
                      <li key={st.id}>{st.title}</li>
                    ))}
                  </ul>
                  <p className="text-gray-700">
                    Al eliminarlo se desvinculará de todas ellas, sin borrar esas historias ni sus capítulos.
                  </p>
                </>
              ) : (
                <p>
                  Este {resourceType} está vinculado a la historia{' '}
                  <strong>&ldquo;{validLinkedStories[0].title}&rdquo;</strong>. Al eliminarlo se desvinculará de ella, sin borrar la historia ni sus capítulos.
                </p>
              )}
            </div>
          )}
        </div>

        {error && (
          <div className="rounded-lg bg-red-50 border-l-4 border-red-600 p-3 text-xs text-red-800 font-medium">
            {error}
          </div>
        )}

        <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 pt-2 border-t border-gray-200">
          <button
            type="button"
            disabled={isDeleting}
            onClick={onCancel}
            className="px-4 py-2 rounded-lg bg-white border border-gray-300 hover:bg-gray-100 disabled:opacity-50 text-gray-800 text-xs font-semibold uppercase tracking-wider cursor-pointer"
          >
            Cancelar
          </button>
          <button
            type="button"
            disabled={isDeleting}
            onClick={onConfirm}
            className="px-4 py-2 rounded-lg bg-red-700 hover:bg-red-800 disabled:opacity-50 text-white text-xs font-bold uppercase tracking-wider cursor-pointer"
          >
            {isDeleting ? 'Eliminando...' : `Eliminar ${resourceType}`}
          </button>
        </div>
      </div>
    </div>
  );
}
