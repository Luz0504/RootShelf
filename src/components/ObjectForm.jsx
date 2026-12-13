'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useRootShelf } from '../context/RootShelfContext';
import { ArrowBackIcon, VectorPlusIcon, SearchIcon } from './Icons';
import { ImagePickerBox } from './ImagePickerBox';
import { DeleteConfirmModal } from './DeleteConfirmModal';

export function ObjectForm({ initialObject = null }) {
  const router = useRouter();
  const {
    currentUser,
    folders,
    objects,
    saveObjects,
    deleteObject,
    isRecordOwner,
    isDummyRecord,
    canDeleteRecord,
    getLinkedStories,
    profileError,
    stories,
    workspacePlaces,
    checkResourceLimit,
    openPlanLimitModal,
    allPlanLimits,
  } = useRootShelf();

  const isReadOnlyDummy = Boolean(
    initialObject && !isRecordOwner(initialObject) && isDummyRecord(initialObject)
  );
  const objectLimit = checkResourceLimit('objects');
  const premiumObjectLimit = allPlanLimits?.premium?.objects;
  const objectFolders = folders.filter((f) => f.type === 'objects');

  const [name, setName] = useState(initialObject?.name || '');
  const [description, setDescription] = useState(initialObject?.description || '');
  const [location, setLocation] = useState(initialObject?.location || '');
  const [appearsIn, setAppearsIn] = useState(initialObject?.appearsIn || '');
  const [imageUrl, setImageUrl] = useState(initialObject?.imageUrl || '');
  const [folderId, setFolderId] = useState(
    initialObject?.folderId || objectFolders[0]?.id || ''
  );

  const [showLocationSearch, setShowLocationSearch] = useState(false);
  const [showStorySearch, setShowStorySearch] = useState(false);
  const [isAddingLocationText, setIsAddingLocationText] = useState(false);
  const [isAddingAppearsInText, setIsAddingAppearsInText] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleteError, setDeleteError] = useState(null);
  const [saveError, setSaveError] = useState(null);

  const canDelete = Boolean(initialObject && canDeleteRecord(initialObject));

  const handleDelete = async () => {
    if (!initialObject || !canDelete || isDeleting || isSubmitting) return;
    setSaveError(null);
    setDeleteError(null);
    setIsDeleting(true);
    try {
      const res = await deleteObject(initialObject.id);
      if (!res?.success) {
        const msg = res?.error || 'No se pudo eliminar el objeto.';
        setDeleteError(msg);
        setSaveError(msg);
        return;
      }
      setConfirmDelete(false);
      router.push('/objects');
    } finally {
      setIsDeleting(false);
    }
  };

  const handleDuplicateToOwn = async () => {
    if (!initialObject || isSubmitting || isDeleting) return;
    setSaveError(null);

    const check = checkResourceLimit('objects');
    if (!check.canCreate) {
      if (check.reason === 'limit_reached') {
        openPlanLimitModal('objects');
      } else {
        setSaveError(
          check.isLoading
            ? 'Verificando el estado de tu plan. Intentá de nuevo en un instante.'
            : 'Debés iniciar sesión con un perfil válido para crear objetos.'
        );
      }
      return;
    }

    const copiedObj = {
      ...initialObject,
      id: `obj-${Date.now()}`,
      authorId: currentUser?.id || '',
      mockId: '',
      isDummy: false,
      storyId: '',
    };

    setIsSubmitting(true);
    try {
      const res = await saveObjects([...objects, copiedObj]);
      if (!res?.success) {
        if (!res?.limitReached) {
          setSaveError(res?.error || 'No se pudo crear la copia del objeto.');
        }
        return;
      }
      if (res.createdId) {
        router.push(`/objects/${res.createdId}/edit`);
      } else {
        router.push('/objects');
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (isReadOnlyDummy || !name.trim() || isSubmitting || isDeleting) return;
    setSaveError(null);

    if (!initialObject) {
      const check = checkResourceLimit('objects');
      if (!check.canCreate) {
        if (check.reason === 'limit_reached') {
          openPlanLimitModal('objects');
        } else {
          setSaveError(
            check.isLoading
              ? 'Verificando el estado de tu plan. Intentá de nuevo en un instante.'
              : 'Debés iniciar sesión con un perfil válido para crear objetos.'
          );
        }
        return;
      }
    }

    const savedObj = {
      ...(initialObject || {}),
      id: initialObject?.id || `obj-${Date.now()}`,
      name: name.trim(),
      description: description.trim(),
      location: location.trim() || undefined,
      appearsIn: appearsIn.trim() || undefined,
      imageUrl,
      folderId,
    };

    setIsSubmitting(true);
    try {
      const res = initialObject
        ? await saveObjects(objects.map((o) => (o.id === initialObject.id ? savedObj : o)))
        : await saveObjects([...objects, savedObj]);

      if (!res?.success) {
        if (!res?.limitReached) {
          setSaveError(res?.error || 'No se pudo guardar el objeto en la base de datos.');
        }
        return;
      }

      router.push('/objects');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleBack = () => {
    if (window.history.length > 1) {
      router.back();
    } else {
      router.push('/objects');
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

      <h1 className="text-3xl md:text-4xl font-bold text-gray-900 tracking-tight">
        {isReadOnlyDummy
          ? 'Objeto de ejemplo'
          : initialObject
          ? 'Editar objeto'
          : 'Objeto nuevo'}
      </h1>

      {isReadOnlyDummy && (
        <div className="rounded-lg bg-[#F9B233]/15 border-l-4 border-[#F9B233] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-1">
            <h4 className="text-sm font-bold text-gray-900">
              Elemento de ejemplo compartido
            </h4>
            <p className="text-xs text-gray-700 leading-relaxed">
              Este objeto forma parte de los ejemplos de RootShelf y se encuentra en modo lectura para conservar su autoría original. Podés crear una copia editable en tu colección.
            </p>
          </div>
          <button
            type="button"
            disabled={isSubmitting}
            onClick={handleDuplicateToOwn}
            className="px-4 py-2 rounded-lg bg-[#134038] hover:bg-[#0e2c26] disabled:opacity-50 text-white text-xs font-bold uppercase tracking-wider shrink-0 cursor-pointer self-start sm:self-auto"
          >
            {isSubmitting ? 'Creando copia...' : 'Crear copia editable'}
          </button>
        </div>
      )}

      {!initialObject && !objectLimit.isLoading && !objectLimit.hasError && objectLimit.isAtLimit && (
        <div className="rounded-lg bg-amber-50 border-l-4 border-[#A3195B] p-4 space-y-2">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <h4 className="text-sm font-bold text-gray-900">
              Límite de objetos alcanzado ({objectLimit.currentUsage} de {objectLimit.limit ?? '—'})
            </h4>
            {!objectLimit.isPremium && (
              <Link
                href="/premium"
                className="px-3 py-1 rounded-md bg-[#A3195B] hover:bg-[#8e154f] text-white text-xs font-bold uppercase tracking-wider self-start sm:self-auto"
              >
                Subir a Premium
              </Link>
            )}
          </div>
          <p className="text-xs text-gray-700 leading-relaxed">
            Tu plan {objectLimit.isPremium ? 'Premium' : 'Free'} permite hasta {objectLimit.limit ?? '—'} objetos creados.{' '}
            {objectLimit.isPremium
              ? 'Para agregar más podés liberar espacio eliminando anteriores.'
              : `Para agregar más podés liberar espacio eliminando anteriores o actualizar a Premium${
                  typeof premiumObjectLimit === 'number'
                    ? ` para obtener hasta ${premiumObjectLimit} objetos`
                    : ''
                }.`}
          </p>
        </div>
      )}

      {(saveError || profileError) && (
        <div className="rounded-lg bg-red-50 border-l-4 border-red-600 p-4 text-sm text-red-800 font-medium">
          {saveError || profileError}
        </div>
      )}

      <form onSubmit={handleSubmit} className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Left Column: 7 cols */}
        <fieldset disabled={isReadOnlyDummy} className="lg:col-span-7 space-y-5 disabled:opacity-85">
          <div className="space-y-1.5">
            <label className="block text-sm font-semibold text-gray-800">
              Nombre
            </label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Ej. Amuleto de la Hoja Coronada"
              className="w-full h-10 px-3 rounded-lg bg-[#9E9E9E]/40 border border-gray-400 text-gray-900 focus:bg-white focus:outline-none focus:border-[#A3195B]"
            />
          </div>

          {objectFolders.length > 0 && (
            <div className="space-y-1.5">
              <label className="block text-sm font-semibold text-gray-800">
                Carpeta
              </label>
              <select
                value={folderId}
                onChange={(e) => setFolderId(e.target.value)}
                className="w-full h-10 px-3 rounded-lg bg-[#9E9E9E]/40 border border-gray-400 text-gray-900 focus:bg-white focus:outline-none focus:border-[#A3195B]"
              >
                {objectFolders.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.name}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="space-y-1.5">
            <label className="block text-sm font-semibold text-gray-800">
              Descripción
            </label>
            <textarea
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Propiedades, origen místico o mecánico, materiales y poder..."
              className="w-full p-3 rounded-lg bg-[#9E9E9E]/40 border border-gray-400 text-gray-900 focus:bg-white focus:outline-none focus:border-[#A3195B] resize-y"
            />
          </div>

          {/* Ubicación */}
          <div className="space-y-2">
            <label className="block text-sm font-semibold text-gray-800">
              Ubicación
            </label>
            {!isReadOnlyDummy && (
              <div className="flex flex-col sm:flex-row gap-2.5 sm:gap-3">
                <button
                  type="button"
                  onClick={() => setIsAddingLocationText(!isAddingLocationText)}
                  className="h-10 px-4 rounded-lg bg-[#9E9E9E] hover:bg-[#8b8b8b] text-white text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer border border-gray-400 w-full sm:w-auto"
                >
                  <VectorPlusIcon className="w-4 h-4 text-white" />
                  <span>Agregar Nuevo</span>
                </button>

                <button
                  type="button"
                  onClick={() => setShowLocationSearch(true)}
                  className="h-10 px-4 rounded-lg bg-[#9E9E9E] hover:bg-[#8b8b8b] text-white text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer border border-gray-400 w-full sm:w-auto"
                >
                  <SearchIcon className="w-4 h-4 text-white" />
                  <span>Buscar en Lugares</span>
                </button>
              </div>
            )}

            {(isAddingLocationText || location) && (
              <div className="pt-2">
                <input
                  type="text"
                  value={location}
                  onChange={(e) => setLocation(e.target.value)}
                  placeholder="Ej. En posesión del protagonista / Templo del Este"
                  className="w-full h-10 px-3 rounded-lg bg-[#9E9E9E]/40 border border-gray-400 text-gray-900 focus:bg-white focus:outline-none focus:border-[#A3195B]"
                />
              </div>
            )}
          </div>

          {/* Aparece en */}
          <div className="space-y-2">
            <label className="block text-sm font-semibold text-gray-800">
              Aparece en
            </label>
            {!isReadOnlyDummy && (
              <div className="flex flex-wrap gap-3">
                <button
                  type="button"
                  onClick={() => setIsAddingAppearsInText(!isAddingAppearsInText)}
                  className="h-10 px-4 rounded-lg bg-[#9E9E9E] hover:bg-[#8b8b8b] text-white text-xs font-semibold flex items-center gap-2 cursor-pointer border border-gray-400"
                >
                  <VectorPlusIcon className="w-4 h-4 text-white" />
                  <span>Agregar Nuevo</span>
                </button>

                <button
                  type="button"
                  onClick={() => setShowStorySearch(true)}
                  className="h-10 px-4 rounded-lg bg-[#9E9E9E] hover:bg-[#8b8b8b] text-white text-xs font-semibold flex items-center gap-2 cursor-pointer border border-gray-400"
                >
                  <SearchIcon className="w-4 h-4 text-white" />
                  <span>Buscar en Historias</span>
                </button>
              </div>
            )}

            {(isAddingAppearsInText || appearsIn) && (
              <div className="pt-2">
                <input
                  type="text"
                  value={appearsIn}
                  onChange={(e) => setAppearsIn(e.target.value)}
                  placeholder="Título de la historia..."
                  className="w-full h-10 px-3 rounded-lg bg-[#9E9E9E]/40 border border-gray-400 text-gray-900 focus:bg-white focus:outline-none focus:border-[#A3195B]"
                />
              </div>
            )}
          </div>
        </fieldset>

        {/* Right Column: 5 cols */}
        <div className="lg:col-span-5 space-y-6">
          <div className="space-y-2">
            <label className="block text-sm font-semibold text-gray-800">
              Ilustración del Objeto
            </label>
            <ImagePickerBox
              imageUrl={imageUrl}
              onChange={(url) => setImageUrl(url)}
              label="Foto del Objeto"
              readOnly={isReadOnlyDummy}
            />
          </div>

          <div className="w-full max-w-sm pt-4 space-y-2">
            {isReadOnlyDummy ? (
              <>
                <button
                  type="button"
                  disabled={isSubmitting}
                  onClick={handleDuplicateToOwn}
                  className="w-full py-3 rounded-lg bg-[#134038] hover:bg-[#0e2c26] disabled:opacity-50 text-white font-bold text-sm uppercase tracking-wider transition-colors cursor-pointer"
                >
                  {isSubmitting ? 'Creando copia...' : 'Crear copia editable'}
                </button>
                <Link
                  href="/objects"
                  className="block w-full py-2.5 rounded-lg bg-white border border-gray-300 hover:bg-gray-100 text-gray-800 font-semibold text-xs uppercase tracking-wider text-center transition-colors"
                >
                  Volver a Objetos
                </Link>
              </>
            ) : (
              <>
                <button
                  type="submit"
                  disabled={isSubmitting || isDeleting || (!initialObject && (objectLimit.isAtLimit || objectLimit.isLoading))}
                  className="w-full py-3 rounded-lg bg-[#A3195B] hover:bg-[#8e154f] disabled:opacity-50 disabled:cursor-not-allowed text-white font-bold text-sm uppercase tracking-wider transition-colors cursor-pointer"
                >
                  {isSubmitting
                    ? 'Guardando...'
                    : initialObject
                    ? 'Guardar Cambios'
                    : objectLimit.isLoading
                    ? 'Verificando plan...'
                    : objectLimit.isAtLimit
                    ? 'Límite de Objetos Alcanzado'
                    : 'Guardar Objeto'}
                </button>

                {initialObject && canDelete && (
                  <div className="pt-2 border-t border-gray-200">
                    <button
                      type="button"
                      disabled={isSubmitting || isDeleting}
                      onClick={() => {
                        setDeleteError(null);
                        setConfirmDelete(true);
                      }}
                      className="w-full py-2.5 rounded-lg bg-white border border-red-300 hover:bg-red-50 text-red-700 font-semibold text-xs uppercase tracking-wider transition-colors cursor-pointer"
                    >
                      Eliminar objeto
                    </button>
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      </form>

      {/* Modal Buscar en Lugares */}
      {showLocationSearch && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="bg-white max-w-md w-full rounded-[10px] border-2 border-[#134038] p-6 space-y-4 max-h-[80vh] flex flex-col">
            <div className="flex items-center justify-between border-b pb-2">
              <h3 className="text-lg font-bold text-gray-900">Buscar en Lugares</h3>
              <button
                type="button"
                onClick={() => setShowLocationSearch(false)}
                className="rounded-md text-gray-400 hover:text-black font-bold text-lg cursor-pointer p-1"
              >
                ✕
              </button>
            </div>
            <div className="flex-1 overflow-y-auto space-y-2">
              {workspacePlaces.map((p) => (
                <div
                  key={p.id}
                  onClick={() => {
                    setLocation(p.name);
                    setShowLocationSearch(false);
                  }}
                  className="p-3 rounded-lg border border-gray-200 hover:bg-gray-50 cursor-pointer flex items-center justify-between"
                >
                  <div className="flex items-center gap-1.5">
                    <span className="font-bold text-sm text-gray-900">{p.name}</span>
                    {isDummyRecord(p) && (
                      <span className="rounded-md px-1.5 py-0.5 bg-[#F9B233] text-gray-950 text-[10px] font-bold uppercase">
                        Ejemplo
                      </span>
                    )}
                  </div>
                  <span className="text-xs text-[#134038] font-bold">+ Seleccionar</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Modal Buscar en Historias */}
      {showStorySearch && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="bg-white max-w-md w-full rounded-[10px] border-2 border-[#134038] p-6 space-y-4 max-h-[80vh] flex flex-col">
            <div className="flex items-center justify-between border-b pb-2">
              <h3 className="text-lg font-bold text-gray-900">Buscar en Historias</h3>
              <button
                type="button"
                onClick={() => setShowStorySearch(false)}
                className="rounded-md text-gray-400 hover:text-black font-bold text-lg cursor-pointer p-1"
              >
                ✕
              </button>
            </div>
            <div className="flex-1 overflow-y-auto space-y-2">
              {stories.map((s) => (
                <div
                  key={s.id}
                  onClick={() => {
                    setAppearsIn(s.title);
                    setShowStorySearch(false);
                  }}
                  className="p-3 rounded-lg border border-gray-200 hover:bg-gray-50 cursor-pointer flex items-center justify-between"
                >
                  <span className="font-bold text-sm text-gray-900">{s.title}</span>
                  <span className="text-xs text-[#134038] font-bold">+ Seleccionar</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
      <DeleteConfirmModal
        isOpen={confirmDelete}
        resourceType="objeto"
        resourceName={initialObject?.name || name}
        linkedStories={initialObject ? getLinkedStories('object', initialObject) : []}
        isDeleting={isDeleting}
        error={deleteError}
        onConfirm={handleDelete}
        onCancel={() => {
          if (!isDeleting) {
            setConfirmDelete(false);
            setDeleteError(null);
          }
        }}
      />
    </div>
  );
}
