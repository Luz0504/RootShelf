'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useRootShelf, INITIAL_FOLDER_IDS } from '../../src/context/RootShelfContext';
import { ArrowBackIcon, VectorPlusIcon } from '../../src/components/Icons';
import { ResourceActionsMenu } from '../../src/components/ResourceActionsMenu';
import { DeleteConfirmModal } from '../../src/components/DeleteConfirmModal';

export default function CharactersPage() {
  const router = useRouter();
  const {
    workspaceCharacters,
    folders,
    saveFolders,
    deleteCharacter,
    canDeleteRecord,
    getLinkedStories,
    isAuthenticated,
    isMounted,
    setShowAuthPrompt,
    isDummyRecord,
    checkResourceLimit,
    openPlanLimitModal,
  } = useRootShelf();

  const [selectedFolderId, setSelectedFolderId] = useState(null);
  const [isAddingFolder, setIsAddingFolder] = useState(false);
  const [newFolderName, setNewFolderName] = useState('');
  const [folderError, setFolderError] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState(null);

  useEffect(() => {
    if (isMounted && !isAuthenticated) {
      setShowAuthPrompt(true);
      router.push('/');
    }
  }, [isMounted, isAuthenticated, router, setShowAuthPrompt]);

  if (!isMounted || !isAuthenticated) return null;

  const visibleCharacters = workspaceCharacters;
  const characterFolders = folders.filter((f) => f.type === 'characters');
  const filteredCharacters = selectedFolderId
    ? visibleCharacters.filter((c) => c.folderId === selectedFolderId)
    : visibleCharacters;

  const handleCreateFolder = (e) => {
    e.preventDefault();
    setFolderError(null);
    const trimmed = newFolderName.trim();
    if (!trimmed) return;

    const check = checkResourceLimit('folders');
    if (!check.canCreate) {
      if (check.reason === 'limit_reached') {
        openPlanLimitModal('folders');
      } else {
        setFolderError('No se pudo verificar el límite de carpetas de tu plan.');
      }
      return;
    }

    const newFolder = {
      id: `folder-${Date.now()}`,
      name: trimmed,
      type: 'characters',
    };

    const res = saveFolders([...folders, newFolder]);
    if (!res?.success) {
      if (!res?.limitReached) {
        setFolderError(res?.error || 'No se pudo crear la carpeta.');
      }
      return;
    }

    setNewFolderName('');
    setIsAddingFolder(false);
    setSelectedFolderId(newFolder.id);
  };

  const handleDeleteFolder = (folderId) => {
    setFolderError(null);
    const res = saveFolders(folders.filter((f) => f.id !== folderId));
    if (!res?.success) {
      setFolderError(res?.error || 'No se pudo eliminar la carpeta.');
      return;
    }
    if (selectedFolderId === folderId) {
      setSelectedFolderId(null);
    }
  };

  const handleBack = () => {
    if (window.history.length > 1) {
      router.back();
    } else {
      router.push('/profile?tab=trabajo');
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget || isDeleting) return;
    setDeleteError(null);
    setIsDeleting(true);
    try {
      const res = await deleteCharacter(deleteTarget.id);
      if (!res?.success) {
        setDeleteError(res?.error || 'No se pudo eliminar el personaje.');
        return;
      }
      setDeleteTarget(null);
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <div className="w-full max-w-7xl mx-auto px-4 md:px-8 py-6 space-y-6">
      <button
        type="button"
        onClick={handleBack}
        className="flex items-center gap-2 text-gray-800 hover:text-[#A3195B] font-semibold text-sm transition-colors cursor-pointer"
      >
        <ArrowBackIcon className="w-5 h-5" />
        <span>Volver</span>
      </button>

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <h1 className="text-2xl sm:text-3xl md:text-4xl font-bold text-gray-900 tracking-tight">
          Personajes
        </h1>
        <Link
          href="/characters/create"
          className="self-start sm:self-auto px-4 py-2 bg-[#A3195B] hover:bg-[#8e154f] text-white text-xs font-semibold uppercase tracking-wider rounded-lg flex items-center gap-2"
        >
          <VectorPlusIcon className="w-4 h-4 text-white" />
          <span>Nuevo Personaje</span>
        </Link>
      </div>

      {/* Folders Row */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-center gap-2 sm:gap-3">
          <button
            type="button"
            onClick={() => setSelectedFolderId(null)}
            className={`h-9 sm:h-11 px-4 sm:px-6 font-semibold text-xs sm:text-sm rounded-lg transition-colors border cursor-pointer ${
              selectedFolderId === null
                ? 'bg-[#134038] text-white border-[#134038]'
                : 'bg-[#9E9E9E] text-gray-900 border-gray-400 hover:bg-[#8e8e8e]'
            }`}
          >
            Todos ({visibleCharacters.length})
          </button>

          {characterFolders.map((folder) => {
            const isSelected = selectedFolderId === folder.id;
            const isCustom = !INITIAL_FOLDER_IDS.has(folder.id);
            return (
              <div key={folder.id} className="inline-flex items-stretch">
                <button
                  type="button"
                  onClick={() => setSelectedFolderId(folder.id)}
                  className={`h-9 sm:h-11 px-4 sm:px-5 font-semibold text-xs sm:text-sm transition-colors border cursor-pointer ${
                    isCustom ? 'rounded-l-lg' : 'rounded-lg'
                  } ${
                    isSelected
                      ? 'bg-[#134038] text-white border-[#134038]'
                      : 'bg-[#9E9E9E] text-gray-900 border-gray-400 hover:bg-[#8e8e8e]'
                  }`}
                >
                  {folder.name}
                </button>
                {isCustom && (
                  <button
                    type="button"
                    onClick={() => handleDeleteFolder(folder.id)}
                    title={`Eliminar carpeta ${folder.name}`}
                    className="h-9 sm:h-11 px-2.5 bg-white hover:bg-red-50 text-gray-600 hover:text-red-700 border border-l-0 border-gray-400 rounded-r-lg text-xs font-bold cursor-pointer"
                  >
                    ✕
                  </button>
                )}
              </div>
            );
          })}

          <button
            type="button"
            onClick={() => {
              setFolderError(null);
              setIsAddingFolder((prev) => !prev);
            }}
            className="h-9 sm:h-11 px-4 bg-white hover:bg-gray-100 text-[#134038] border border-dashed border-[#134038] rounded-lg font-semibold text-xs sm:text-sm cursor-pointer"
          >
            + Nueva Carpeta
          </button>
        </div>

        {isAddingFolder && (
          <form onSubmit={handleCreateFolder} className="flex flex-wrap items-center gap-2 bg-white border border-gray-300 rounded-[10px] p-3 max-w-md">
            <input
              type="text"
              value={newFolderName}
              onChange={(e) => setNewFolderName(e.target.value)}
              placeholder="Nombre de la carpeta..."
              className="flex-1 h-9 px-3 border border-gray-300 rounded-lg text-sm focus:outline-none focus:border-[#134038]"
              autoFocus
            />
            <button
              type="submit"
              className="h-9 px-4 bg-[#134038] hover:bg-[#0e2c26] text-white text-xs font-bold uppercase tracking-wider rounded-lg cursor-pointer"
            >
              Crear
            </button>
            <button
              type="button"
              onClick={() => {
                setIsAddingFolder(false);
                setNewFolderName('');
                setFolderError(null);
              }}
              className="h-9 px-3 bg-gray-200 hover:bg-gray-300 text-gray-800 text-xs font-semibold rounded-lg cursor-pointer"
            >
              Cancelar
            </button>
          </form>
        )}

        {folderError && (
          <p className="text-xs text-red-700 font-semibold">{folderError}</p>
        )}
      </div>

      {/* Characters Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-6">
        <Link
          href="/characters/create"
          className="aspect-[3/4] bg-[#9E9E9E] hover:bg-[#8d8d8d] transition-colors flex flex-col items-center justify-center p-6 text-center cursor-pointer border border-gray-300 rounded-[10px] group"
        >
          <VectorPlusIcon className="w-16 h-16 text-white group-hover:scale-105 transition-transform mb-3" />
          <span className="text-white text-base font-bold">Agregar personaje</span>
        </Link>

        {filteredCharacters.map((char) => {
          const fullName = `${char.firstName || ''} ${char.lastName || ''}`.trim() || 'Personaje';
          const canDelete = canDeleteRecord(char);
          return (
            <div
              key={char.id}
              className="aspect-[3/4] bg-[#9E9E9E] hover:bg-[#8d8d8d] transition-colors p-4 flex flex-col justify-between border border-gray-300 rounded-[10px] overflow-hidden relative group"
            >
              <Link
                href={`/characters/${char.id}/edit`}
                className="absolute inset-0 z-0 overflow-hidden"
                aria-label={`Ver o editar ${fullName}`}
              >
                {char.imageUrl && (
                  <img
                    src={char.imageUrl}
                    alt={fullName}
                    className="w-full h-full object-cover opacity-60 group-hover:opacity-75 transition-opacity"
                  />
                )}
              </Link>
              <div className="relative z-20 flex items-start justify-between gap-2 pointer-events-none">
                <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                  <span className="inline-block px-2 py-0.5 bg-[#A3195B] text-white text-[10px] font-bold uppercase tracking-wider rounded-md truncate">
                    {char.roleInStory || 'Personaje'}
                  </span>
                  {isDummyRecord(char) && (
                    <span className="inline-block px-2 py-0.5 bg-[#F9B233] text-gray-950 text-[10px] font-bold uppercase tracking-wider rounded-md">
                      Ejemplo
                    </span>
                  )}
                </div>
                <div className="pointer-events-auto shrink-0">
                  <ResourceActionsMenu
                    editHref={`/characters/${char.id}/edit`}
                    editLabel={canDelete ? 'Editar personaje' : 'Ver ejemplo'}
                    canDelete={canDelete}
                    ariaLabel={`Opciones de ${fullName}`}
                    onDelete={() => {
                      setDeleteError(null);
                      setDeleteTarget(char);
                    }}
                  />
                </div>
              </div>
              <div className="relative z-10 bg-white/90 rounded-lg p-2.5 pointer-events-none">
                <h3 className="text-base font-bold text-gray-900 line-clamp-1">
                  {fullName}
                </h3>
                <p className="text-xs text-gray-700 line-clamp-2 mt-0.5">
                  {char.description || 'Sin descripción.'}
                </p>
              </div>
            </div>
          );
        })}
      </div>

      <DeleteConfirmModal
        isOpen={Boolean(deleteTarget)}
        resourceType="personaje"
        resourceName={
          deleteTarget
            ? `${deleteTarget.firstName || ''} ${deleteTarget.lastName || ''}`.trim()
            : ''
        }
        linkedStories={deleteTarget ? getLinkedStories('character', deleteTarget) : []}
        isDeleting={isDeleting}
        error={deleteError}
        onConfirm={handleConfirmDelete}
        onCancel={() => {
          if (!isDeleting) {
            setDeleteTarget(null);
            setDeleteError(null);
          }
        }}
      />
    </div>
  );
}

