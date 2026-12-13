'use client';

import React, { useState, useEffect, useRef, Suspense } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useRootShelf, INITIAL_FOLDER_IDS } from '../../src/context/RootShelfContext';
import { VectorPlusIcon, UserIcon, ArrowBackIcon } from '../../src/components/Icons';
import { BookCover } from '../../src/components/BookCover';
import { ResourceActionsMenu } from '../../src/components/ResourceActionsMenu';
import { DeleteConfirmModal } from '../../src/components/DeleteConfirmModal';
import { SaveStoryButton } from '../../src/components/SaveStoryButton';

const PRESET_STATUSES = [
  { label: 'Disponible', color: '#134038' },
  { label: 'Escribiendo nuevo capítulo', color: '#A3195B' },
  { label: 'Leyendo', color: '#F9B233' },
  { label: 'Ausente', color: '#9E9E9E' },
];

function ProfileContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const initialTab = searchParams.get('tab') || 'leidos';

  const {
    isAuthenticated,
    currentUser,
    updateProfile,
    logout,
    setShowAuthPrompt,
    stories,
    savedStories,
    workspaceCharacters,
    workspacePlaces,
    workspaceObjects,
    notes,
    saveNotes,
    folders,
    saveFolders,
    isStoryOwner,
    isDummyRecord,
    canDeleteRecord,
    getLinkedStories,
    deleteStory,
    deleteCharacter,
    deletePlace,
    deleteObject,
    profileError,
    planTier,
    isPremium,
    planLimits,
    allPlanLimits,
    isLoadingSubscription,
    subscriptionError,
    limitsError,
    refreshSubscription,
    retrySubscription,
    checkResourceLimit,
    openPlanLimitModal,
  } = useRootShelf();

  const [currentTab, setCurrentTab] = useState(initialTab);
  const [workspaceSubTab, setWorkspaceSubTab] = useState('personajes');
  const [isEditingProfile, setIsEditingProfile] = useState(false);
  const [isEditingStatus, setIsEditingStatus] = useState(false);

  const [userName, setUserName] = useState(currentUser?.username || '');
  const [userBio, setUserBio] = useState(currentUser?.bio || '');
  const [userStatus, setUserStatus] = useState(currentUser?.status || 'Disponible');

  const tabParam = searchParams.get('tab');
  useEffect(() => {
    if (tabParam && ['leidos', 'escritos', 'trabajo', 'plan'].includes(tabParam)) {
      setCurrentTab(tabParam);
    }
  }, [tabParam]);

  useEffect(() => {
    if (isAuthenticated && currentTab === 'plan') {
      refreshSubscription({ silent: true });
    }
  }, [isAuthenticated, currentTab, refreshSubscription]);

  useEffect(() => {
    if (currentUser) {
      setUserName(currentUser.username || '');
      setUserBio(currentUser.bio || '');
      setUserStatus(currentUser.status || 'Disponible');
    }
  }, [currentUser]);

  // Notes & Folders modal state
  const [showNotesModal, setShowNotesModal] = useState(false);
  const [newNote, setNewNote] = useState('');
  const [noteModalError, setNoteModalError] = useState(null);
  const [editingNoteIndex, setEditingNoteIndex] = useState(null);
  const [editingNoteText, setEditingNoteText] = useState('');

  const [showFolderModal, setShowFolderModal] = useState(false);
  const [newFolderName, setNewFolderName] = useState('');
  const [newFolderType, setNewFolderType] = useState('characters');
  const [folderModalError, setFolderModalError] = useState(null);

  const [deleteState, setDeleteState] = useState(null);
  const [isDeletingResource, setIsDeletingResource] = useState(false);
  const [deleteResourceError, setDeleteResourceError] = useState(null);
  const [favoriteTabError, setFavoriteTabError] = useState(null);

  const avatarInputRef = useRef(null);

  const handleAvatarFileChange = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        updateProfile({ avatar: reader.result });
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSaveProfileInfo = () => {
    updateProfile({
      username: userName,
      bio: userBio,
      status: userStatus,
    });
    setIsEditingProfile(false);
  };

  const handleSelectStatus = (newStatus) => {
    setUserStatus(newStatus);
    updateProfile({ status: newStatus });
    setIsEditingStatus(false);
  };

  const handleLogout = () => {
    logout();
    router.push('/');
  };

  const handleBack = () => {
    if (window.history.length > 1) {
      router.back();
    } else {
      router.push('/');
    }
  };

  const handleConfirmResourceDelete = async () => {
    if (!deleteState?.item || isDeletingResource) return;
    setDeleteResourceError(null);
    setIsDeletingResource(true);
    try {
      let res;
      if (deleteState.resourceType === 'historia') {
        res = await deleteStory(deleteState.item.id);
      } else if (deleteState.resourceType === 'personaje') {
        res = await deleteCharacter(deleteState.item.id);
      } else if (deleteState.resourceType === 'lugar') {
        res = await deletePlace(deleteState.item.id);
      } else if (deleteState.resourceType === 'objeto') {
        res = await deleteObject(deleteState.item.id);
      }

      if (!res?.success) {
        setDeleteResourceError(
          res?.error || `No se pudo eliminar ${deleteState.resourceType === 'historia' ? 'la historia' : `el ${deleteState.resourceType}`}.`
        );
        return;
      }
      setDeleteState(null);
    } finally {
      setIsDeletingResource(false);
    }
  };

  // Filter user stories & workspace resources by ownership
  const userWrittenStories = isAuthenticated
    ? stories.filter((s) => isStoryOwner(s))
    : [];

  const myCharacters = isAuthenticated ? workspaceCharacters : [];

  const myPlaces = isAuthenticated ? workspacePlaces : [];

  const myObjects = isAuthenticated ? workspaceObjects : [];

  const customFolders = isAuthenticated
    ? folders.filter((f) => f && f.id && !INITIAL_FOLDER_IDS.has(f.id))
    : [];

  const readStories = isAuthenticated ? savedStories : [];

  const totalChaptersPublished = userWrittenStories.reduce(
    (acc, s) => acc + (s.chapters?.length || 0),
    0
  );

  const statusColor =
    PRESET_STATUSES.find((s) => s.label === currentUser?.status)?.color || '#A3195B';

  return (
    <div className="w-full max-w-7xl mx-auto px-4 md:px-8 py-8 space-y-8">
      {/* Back button */}
      <div>
        <button
          type="button"
          onClick={handleBack}
          className="flex items-center gap-2 text-[#134038] hover:opacity-80 font-normal text-sm transition-opacity cursor-pointer"
        >
          <ArrowBackIcon className="w-5 h-5" />
          <span>Volver</span>
        </button>
      </div>

      {/* Profile Header */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center gap-6 md:gap-8">
        {isAuthenticated ? (
          <>
            <input
              ref={avatarInputRef}
              type="file"
              accept="image/*"
              onChange={handleAvatarFileChange}
              className="hidden"
            />
            {/* Avatar block with sharp corners or intentional circular exception */}
            <div
              onClick={() => avatarInputRef.current?.click()}
              className="w-28 h-28 md:w-36 md:h-36 bg-[#9E9E9E] hover:bg-[#8e8e8e] border border-gray-300 rounded-[10px] flex items-center justify-center shrink-0 cursor-pointer relative overflow-hidden group transition-colors"
              title="Hacer clic para agregar o cambiar foto de usuario"
            >
              {currentUser?.avatar ? (
                <>
                  <img
                    src={currentUser.avatar}
                    alt={currentUser?.username || 'Usuario'}
                    className="w-full h-full object-cover"
                  />
                  <div className="absolute inset-0 bg-black/45 opacity-0 group-hover:opacity-100 transition-opacity flex flex-col items-center justify-center gap-1 p-2 text-center">
                    <VectorPlusIcon className="w-8 h-8 text-white" />
                    <span className="text-[10px] font-semibold text-white uppercase tracking-wider">
                      Cambiar foto
                    </span>
                  </div>
                </>
              ) : (
                <div className="flex flex-col items-center justify-center gap-1.5 p-2 text-center">
                  <VectorPlusIcon className="w-10 h-10 text-white group-hover:scale-105 transition-transform" />
                  <span className="text-[10px] font-semibold text-white uppercase tracking-wider">
                    Foto de usuario
                  </span>
                </div>
              )}
            </div>
          </>
        ) : (
          /* Visitor Avatar block */
          <div
            onClick={() => router.push('/register')}
            className="w-28 h-28 md:w-36 md:h-36 bg-[#9E9E9E] hover:bg-[#8e8e8e] border border-gray-300 rounded-[10px] overflow-hidden flex flex-col items-center justify-center shrink-0 cursor-pointer text-center p-3 transition-colors"
            title="Iniciá sesión para acceder a tu perfil"
          >
            <UserIcon className="w-12 h-12 text-white opacity-80" />
            <span className="text-[10px] font-bold text-white uppercase tracking-wider mt-2">
              Visitante
            </span>
          </div>
        )}

        <div className="space-y-2 flex-1">
          {!isAuthenticated ? (
            /* Visitor Profile Information */
            <div className="space-y-3">
              <div className="flex flex-wrap items-center gap-3">
                <h1 className="text-2xl md:text-3xl font-bold text-gray-900 tracking-tight">
                  Visitante
                </h1>
                <span className="px-2.5 py-0.5 bg-gray-300 text-gray-800 text-xs font-semibold uppercase tracking-wider rounded-md">
                  Modo Invitado
                </span>
              </div>
              <p className="text-sm text-gray-600 max-w-2xl leading-relaxed">
                Estás explorando RootShelf en modo invitado. Creá una cuenta o iniciá sesión para organizar tus lecturas, guardar favoritos y crear tus propias historias.
              </p>
              <div className="pt-1">
                <button
                  type="button"
                  onClick={() => router.push('/register')}
                  className="px-5 py-2 bg-[#A3195B] hover:bg-[#8e154f] text-white text-xs font-semibold uppercase tracking-wider rounded-lg transition-colors cursor-pointer"
                >
                  Iniciar sesión
                </button>
              </div>
            </div>
          ) : (
            /* Authenticated User Profile Information */
            <>
              {isEditingProfile ? (
                <div className="space-y-3 max-w-xl">
                  <div>
                    <label className="block text-xs font-semibold text-gray-700 uppercase tracking-wider mb-1">
                      Nombre de Usuario
                    </label>
                    <input
                      type="text"
                      value={userName}
                      onChange={(e) => setUserName(e.target.value)}
                      className="w-full h-9 px-3 bg-white border border-[#134038] rounded-lg text-sm focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-gray-700 uppercase tracking-wider mb-1">
                      Descripción de Perfil
                    </label>
                    <textarea
                      rows={2}
                      value={userBio}
                      onChange={(e) => setUserBio(e.target.value)}
                      className="w-full p-2 bg-white border border-[#134038] rounded-lg text-sm focus:outline-none resize-none"
                    />
                  </div>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={handleSaveProfileInfo}
                      className="px-4 py-1.5 bg-[#A3195B] hover:bg-[#8e154f] text-white text-xs font-semibold uppercase tracking-wider rounded-lg cursor-pointer"
                    >
                      Guardar
                    </button>
                    <button
                      type="button"
                      onClick={() => setIsEditingProfile(false)}
                      className="px-4 py-1.5 bg-gray-300 hover:bg-gray-400 text-gray-800 text-xs font-semibold uppercase tracking-wider rounded-lg cursor-pointer"
                    >
                      Cancelar
                    </button>
                  </div>
                </div>
              ) : (
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2.5 sm:gap-3">
                    <h1 className="text-2xl md:text-3xl font-bold text-gray-900 tracking-tight">
                      {currentUser?.username || 'Usuario'}
                    </h1>

                    {isLoadingSubscription && !planTier ? (
                      <span className="px-2.5 py-0.5 bg-gray-100 text-gray-500 text-[11px] font-semibold uppercase tracking-wider rounded-md">
                        Verificando plan...
                      </span>
                    ) : subscriptionError ? (
                      <button
                        type="button"
                        onClick={() => setCurrentTab('plan')}
                        className="px-2.5 py-0.5 bg-amber-100 hover:bg-amber-200 text-amber-900 text-[11px] font-semibold uppercase tracking-wider rounded-md cursor-pointer"
                        title="No se pudo verificar el estado de tu plan"
                      >
                        Plan sin verificar
                      </button>
                    ) : isPremium ? (
                      <Link
                        href="/premium"
                        className="px-2.5 py-0.5 bg-gradient-to-r from-[#F9B233] to-[#e59f23] text-gray-900 text-[11px] font-bold uppercase tracking-wider rounded-md flex items-center gap-1 shadow-xs hover:opacity-90"
                      >
                        <span>★</span>
                        <span>Premium</span>
                      </Link>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setCurrentTab('plan')}
                        className="px-2.5 py-0.5 bg-gray-200 hover:bg-gray-300 text-gray-700 text-[11px] font-semibold uppercase tracking-wider rounded-md cursor-pointer"
                        title="Ver detalles de tu plan Free"
                      >
                        Plan Free
                      </button>
                    )}

                    <div className="relative">
                      <button
                        type="button"
                        onClick={() => setIsEditingStatus(!isEditingStatus)}
                        className="px-2.5 py-0.5 text-white text-xs font-semibold uppercase tracking-wider rounded-md flex items-center gap-1.5 cursor-pointer"
                        style={{ backgroundColor: statusColor }}
                        title="Cambiar estado"
                      >
                        <span className="w-2 h-2 rounded-full bg-white animate-pulse" />
                        <span>{currentUser?.status || 'Disponible'}</span>
                      </button>

                      {isEditingStatus && (
                        <div className="absolute left-0 mt-2 w-56 bg-white border border-gray-300 rounded-lg shadow-xl z-30 p-2 space-y-1">
                          <div className="text-[10px] uppercase font-bold text-gray-500 px-2 py-1">
                            Seleccionar Estado
                          </div>
                          {PRESET_STATUSES.map((st) => (
                            <button
                              key={st.label}
                              type="button"
                              onClick={() => handleSelectStatus(st.label)}
                              className="w-full text-left px-2 py-1.5 text-xs text-gray-800 hover:bg-[#EFEFEF] rounded-md flex items-center gap-2 cursor-pointer"
                            >
                              <span
                                className="w-2.5 h-2.5 rounded-full"
                                style={{ backgroundColor: st.color }}
                              />
                              <span>{st.label}</span>
                            </button>
                          ))}
                        </div>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={() => setIsEditingProfile(true)}
                      className="text-xs text-[#134038] hover:underline font-semibold cursor-pointer"
                    >
                      Editar Perfil
                    </button>

                    <button
                      type="button"
                      onClick={handleLogout}
                      className="text-xs text-[#A3195B] hover:underline font-semibold cursor-pointer sm:ml-auto"
                    >
                      Cerrar sesión
                    </button>
                  </div>

                  <p className="text-sm text-gray-600 max-w-2xl leading-relaxed">
                    {currentUser?.bio || 'Lector y creador de historias en RootShelf.'}
                  </p>
                </div>
              )}

              {/* Stats badges */}
              <div className="flex flex-wrap gap-2.5 sm:gap-4 pt-3 text-xs text-gray-700">
                <div className="bg-white border border-gray-300 rounded-lg px-3 py-1.5">
                  <span className="font-bold text-[#A3195B] mr-1.5">
                    {userWrittenStories.length}
                  </span>
                  Historias Escritas
                </div>
                <div className="bg-white border border-gray-300 rounded-lg px-3 py-1.5">
                  <span className="font-bold text-[#134038] mr-1.5">
                    {totalChaptersPublished}
                  </span>
                  Capítulos Publicados
                </div>
              </div>
            </>
          )}
        </div>
      </div>

      {isAuthenticated && profileError && (
        <div className="bg-red-50 border-l-4 border-red-600 rounded-lg p-4 text-sm text-red-800 font-medium">
          No se pudo verificar o inicializar tu perfil en la base de datos ({profileError}). Revisá tu sesión antes de crear contenido.
        </div>
      )}

      {/* Tabs Row */}
      <div className="border-b border-gray-300 flex items-center gap-2 md:gap-4 overflow-x-auto">
        <button
          type="button"
          onClick={() => setCurrentTab('leidos')}
          className={`py-3 px-4 text-sm font-bold uppercase tracking-wider transition-colors cursor-pointer border-b-2 whitespace-nowrap ${
            currentTab === 'leidos'
              ? 'border-[#A3195B] text-[#A3195B]'
              : 'border-transparent text-gray-600 hover:text-gray-900'
          }`}
        >
          Libros Leídos {isAuthenticated && `(${readStories.length})`}
        </button>

        <button
          type="button"
          onClick={() => setCurrentTab('escritos')}
          className={`py-3 px-4 text-sm font-bold uppercase tracking-wider transition-colors cursor-pointer border-b-2 whitespace-nowrap ${
            currentTab === 'escritos'
              ? 'border-[#A3195B] text-[#A3195B]'
              : 'border-transparent text-gray-600 hover:text-gray-900'
          }`}
        >
          Libros Escritos {isAuthenticated && `(${userWrittenStories.length})`}
        </button>

        <button
          type="button"
          onClick={() => setCurrentTab('trabajo')}
          className={`py-3 px-4 text-sm font-bold uppercase tracking-wider transition-colors cursor-pointer border-b-2 whitespace-nowrap ${
            currentTab === 'trabajo'
              ? 'border-[#A3195B] text-[#A3195B]'
              : 'border-transparent text-gray-600 hover:text-gray-900'
          }`}
        >
          Área de Trabajo
        </button>

        <button
          type="button"
          onClick={() => setCurrentTab('plan')}
          className={`py-3 px-4 text-sm font-bold uppercase tracking-wider transition-colors cursor-pointer border-b-2 whitespace-nowrap ${
            currentTab === 'plan'
              ? 'border-[#A3195B] text-[#A3195B]'
              : 'border-transparent text-gray-600 hover:text-gray-900'
          }`}
        >
          Mi Plan{' '}
          {!isAuthenticated
            ? ''
            : isLoadingSubscription && !planTier
            ? ''
            : subscriptionError
            ? '(!)'
            : isPremium
            ? '★ Premium'
            : '(Free)'}
        </button>
      </div>

      {/* Tab 1: Libros Leídos */}
      {currentTab === 'leidos' && (
        <div className="space-y-6">
          {!isAuthenticated ? (
            <div className="bg-white border border-gray-300 rounded-[10px] p-12 text-center space-y-4">
              <UserIcon className="w-12 h-12 mx-auto text-gray-400" />
              <h3 className="text-lg font-bold text-gray-900">
                Tu historial de lecturas está vacío
              </h3>
              <p className="text-sm text-gray-600 max-w-md mx-auto">
                Iniciá sesión para organizar tus lecturas y acceder a tu espacio personal.
              </p>
              <button
                type="button"
                onClick={() => router.push('/register')}
                className="px-6 py-2.5 bg-[#A3195B] hover:bg-[#8e154f] text-white text-xs font-semibold uppercase tracking-wider rounded-lg cursor-pointer"
              >
                Iniciar sesión
              </button>
            </div>
          ) : readStories.length === 0 ? (
            <div className="bg-white border border-gray-300 rounded-[10px] p-10 text-center space-y-3">
              <p className="text-sm text-gray-600">
                Aún no has guardado historias en tu biblioteca. Explorá el catálogo principal y tocá Guardar para agregarlas aquí.
              </p>
              <Link
                href="/"
                className="inline-block px-5 py-2 bg-[#134038] hover:bg-[#0e2c26] text-white text-xs font-semibold uppercase tracking-wider rounded-lg transition-colors"
              >
                Explorar historias
              </Link>
            </div>
          ) : (
            <div className="space-y-4">
              {favoriteTabError && (
                <div className="bg-red-50 border-l-4 border-red-600 rounded-lg p-3 text-xs text-red-800 font-medium flex items-center justify-between gap-2">
                  <span>{favoriteTabError}</span>
                  <button
                    type="button"
                    onClick={() => setFavoriteTabError(null)}
                    className="text-red-700 hover:text-red-900 font-bold cursor-pointer"
                    aria-label="Cerrar aviso"
                  >
                    ✕
                  </button>
                </div>
              )}

              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-4">
                {readStories.map((story) => (
                  <div
                    key={story.id}
                    className="group flex flex-col transition-transform duration-200 ease-out hover:-translate-y-0.5 motion-reduce:transform-none"
                  >
                    <div className="w-full aspect-[3/4] relative border border-gray-300 rounded-lg overflow-hidden shadow-xs group-hover:shadow-md transition-shadow duration-200">
                      <Link
                        href={`/reader/${story.id}`}
                        className="block w-full h-full cursor-pointer"
                        aria-label={`Leer ${story.title}`}
                      >
                        <BookCover
                          coverUrl={story.coverUrl}
                          title={story.title}
                          author={story.author}
                          genre={story.genre}
                          id={story.id}
                        />
                      </Link>
                      <div className="absolute top-2 right-2 z-20">
                        <SaveStoryButton
                          story={story}
                          variant="icon"
                          onError={(msg) => setFavoriteTabError(msg)}
                        />
                      </div>
                    </div>
                    <div className="pt-2">
                      <Link href={`/reader/${story.id}`} className="block cursor-pointer">
                        <h4 className="text-sm font-semibold text-gray-900 group-hover:text-[#A3195B] transition-colors duration-150 line-clamp-1">
                          {story.title}
                        </h4>
                        <p className="text-xs text-gray-600 line-clamp-1">{story.author}</p>
                        <p className="text-[11px] text-gray-500 line-clamp-1 mt-0.5">
                          {story.genre || 'Ficción general'} • {story.chapters?.length || 0} cap.
                        </p>
                      </Link>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Tab 2: Libros Escritos */}
      {currentTab === 'escritos' && (
        <div className="space-y-6">
          {!isAuthenticated ? (
            <div className="bg-white border border-gray-300 rounded-[10px] p-12 text-center space-y-4">
              <UserIcon className="w-12 h-12 mx-auto text-gray-400" />
              <h3 className="text-lg font-bold text-gray-900">
                No tenés historias publicadas
              </h3>
              <p className="text-sm text-gray-600 max-w-md mx-auto">
                Iniciá sesión para organizar tus lecturas y acceder a tu espacio personal.
              </p>
              <button
                type="button"
                onClick={() => router.push('/register')}
                className="px-6 py-2.5 bg-[#A3195B] hover:bg-[#8e154f] text-white text-xs font-semibold uppercase tracking-wider rounded-lg cursor-pointer"
              >
                Iniciar sesión
              </button>
            </div>
          ) : (
            <>
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-xl font-bold text-gray-900 tracking-tight">
                    Tus Historias
                  </h2>
                  <p className="text-xs text-gray-600">
                    Obras creadas y gestionadas con tu cuenta.
                  </p>
                </div>
                <Link
                  href="/stories/create"
                  className="px-4 py-2 bg-[#A3195B] hover:bg-[#8e154f] text-white text-xs font-semibold uppercase tracking-wider rounded-lg flex items-center gap-2 cursor-pointer"
                >
                  <VectorPlusIcon className="w-4 h-4 text-white" />
                  <span>Crear Nueva Historia</span>
                </Link>
              </div>

              {userWrittenStories.length === 0 ? (
                <div className="bg-white border border-gray-300 rounded-[10px] p-12 text-center space-y-4">
                  <p className="text-gray-600 text-sm">
                    Aún no creaste ninguna historia.
                  </p>
                  <Link
                    href="/stories/create"
                    className="inline-block px-5 py-2 bg-[#134038] text-white text-xs font-semibold uppercase tracking-wider rounded-lg"
                  >
                    Crear primera historia
                  </Link>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                  {userWrittenStories.map((story) => (
                    <div
                      key={story.id}
                      className="bg-white border border-gray-300 rounded-[10px] p-5 space-y-4 flex flex-col justify-between"
                    >
                      <div className="space-y-2">
                        <div className="flex items-start justify-between gap-2">
                          <h3 className="text-lg font-bold text-gray-900 line-clamp-1">
                            {story.title}
                          </h3>
                          <div className="flex items-center gap-1.5 shrink-0">
                            {story.isDraft ? (
                              <span className="px-2 py-0.5 bg-yellow-100 text-yellow-800 text-[10px] font-bold uppercase rounded-md">
                                Borrador
                              </span>
                            ) : (
                              <span className="px-2 py-0.5 bg-green-100 text-green-800 text-[10px] font-bold uppercase rounded-md">
                                Publicado
                              </span>
                            )}
                            <ResourceActionsMenu
                              editHref={`/stories/${story.id}/edit`}
                              editLabel="Editar detalles"
                              secondaryHref={`/reader/${story.id}`}
                              secondaryLabel="Leer historia"
                              canDelete={canDeleteRecord(story)}
                              ariaLabel={`Opciones de ${story.title}`}
                              onDelete={() => {
                                setDeleteResourceError(null);
                                setDeleteState({ resourceType: 'historia', item: story });
                              }}
                            />
                          </div>
                        </div>
                        <p className="text-xs text-gray-500 font-medium">
                          {story.genre} • {story.chapters?.length || 0} capítulos
                        </p>
                        <p className="text-xs text-gray-600 line-clamp-3">
                          {story.description || 'Sin descripción.'}
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-gray-200">
                        <Link
                          href={`/stories/${story.id}/chapters/create`}
                          className="flex-1 py-1.5 px-2 bg-[#A3195B] hover:bg-[#8e154f] active:scale-[0.98] text-white text-xs font-semibold uppercase tracking-wider rounded-lg text-center transition-all"
                        >
                          + Capítulo
                        </Link>
                        <Link
                          href={`/stories/${story.id}/edit`}
                          className="py-1.5 px-2.5 bg-[#134038] hover:bg-[#0e2c26] active:scale-[0.98] text-white text-xs font-semibold uppercase tracking-wider rounded-lg text-center transition-all"
                        >
                          Detalles
                        </Link>
                        <Link
                          href={`/reader/${story.id}`}
                          className="py-1.5 px-3 bg-gray-200 hover:bg-gray-300 active:scale-[0.98] text-gray-800 text-xs font-semibold uppercase tracking-wider rounded-lg text-center transition-all"
                        >
                          Leer
                        </Link>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </>
          )}
        </div>
      )}

      {/* Tab 3: Área de Trabajo */}
      {currentTab === 'trabajo' && (
        <div className="space-y-6">
          {!isAuthenticated ? (
            <div className="bg-white border border-gray-300 rounded-[10px] p-12 text-center space-y-4">
              <UserIcon className="w-12 h-12 mx-auto text-gray-400" />
              <h3 className="text-lg font-bold text-gray-900">
                Área de trabajo privada
              </h3>
              <p className="text-sm text-gray-600 max-w-md mx-auto">
                Iniciá sesión para organizar tus lecturas y acceder a tu espacio personal.
              </p>
              <button
                type="button"
                onClick={() => router.push('/register')}
                className="px-6 py-2.5 bg-[#A3195B] hover:bg-[#8e154f] text-white text-xs font-semibold uppercase tracking-wider rounded-lg cursor-pointer"
              >
                Iniciar sesión
              </button>
            </div>
          ) : (
            <div className="space-y-6">
              {/* Workspace Subtabs */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-gray-300 pb-3">
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => setWorkspaceSubTab('personajes')}
                    className={`px-3 py-1.5 text-xs font-bold uppercase tracking-wider rounded-lg cursor-pointer ${
                      workspaceSubTab === 'personajes'
                        ? 'bg-[#134038] text-white'
                        : 'bg-white border border-gray-300 text-gray-700 hover:bg-gray-100'
                    }`}
                  >
                    Personajes ({myCharacters.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setWorkspaceSubTab('lugares')}
                    className={`px-3 py-1.5 text-xs font-bold uppercase tracking-wider rounded-lg cursor-pointer ${
                      workspaceSubTab === 'lugares'
                        ? 'bg-[#134038] text-white'
                        : 'bg-white border border-gray-300 text-gray-700 hover:bg-gray-100'
                    }`}
                  >
                    Lugares ({myPlaces.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setWorkspaceSubTab('objetos')}
                    className={`px-3 py-1.5 text-xs font-bold uppercase tracking-wider rounded-lg cursor-pointer ${
                      workspaceSubTab === 'objetos'
                        ? 'bg-[#134038] text-white'
                        : 'bg-white border border-gray-300 text-gray-700 hover:bg-gray-100'
                    }`}
                  >
                    Objetos ({myObjects.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setWorkspaceSubTab('notas')}
                    className={`px-3 py-1.5 text-xs font-bold uppercase tracking-wider rounded-lg cursor-pointer ${
                      workspaceSubTab === 'notas'
                        ? 'bg-[#134038] text-white'
                        : 'bg-white border border-gray-300 text-gray-700 hover:bg-gray-100'
                    }`}
                  >
                    Notas Rápidas ({notes.length})
                  </button>
                </div>

                <div>
                  {workspaceSubTab === 'personajes' && (
                    <Link
                      href="/characters/create"
                      className="px-3 py-1.5 bg-[#A3195B] hover:bg-[#8e154f] text-white text-xs font-semibold uppercase tracking-wider rounded-lg flex items-center gap-1.5"
                    >
                      <VectorPlusIcon className="w-3.5 h-3.5 text-white" />
                      <span>Nuevo Personaje</span>
                    </Link>
                  )}
                  {workspaceSubTab === 'lugares' && (
                    <Link
                      href="/places/create"
                      className="px-3 py-1.5 bg-[#A3195B] hover:bg-[#8e154f] text-white text-xs font-semibold uppercase tracking-wider rounded-lg flex items-center gap-1.5"
                    >
                      <VectorPlusIcon className="w-3.5 h-3.5 text-white" />
                      <span>Nuevo Lugar</span>
                    </Link>
                  )}
                  {workspaceSubTab === 'objetos' && (
                    <Link
                      href="/objects/create"
                      className="px-3 py-1.5 bg-[#A3195B] hover:bg-[#8e154f] text-white text-xs font-semibold uppercase tracking-wider rounded-lg flex items-center gap-1.5"
                    >
                      <VectorPlusIcon className="w-3.5 h-3.5 text-white" />
                      <span>Nuevo Objeto</span>
                    </Link>
                  )}
                  {workspaceSubTab === 'notas' && (
                    <button
                      type="button"
                      onClick={() => {
                        setNoteModalError(null);
                        setShowNotesModal(true);
                      }}
                      className="px-3 py-1.5 bg-[#A3195B] hover:bg-[#8e154f] text-white text-xs font-semibold uppercase tracking-wider rounded-lg flex items-center gap-1.5 cursor-pointer"
                    >
                      <VectorPlusIcon className="w-3.5 h-3.5 text-white" />
                      <span>Nueva Nota</span>
                    </button>
                  )}
                </div>
              </div>

              {/* Personajes */}
              {workspaceSubTab === 'personajes' && (
                myCharacters.length === 0 ? (
                  <div className="bg-white border border-gray-300 rounded-[10px] p-8 text-center text-sm text-gray-600">
                    Aún no creaste ningún personaje.
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                    {myCharacters.map((ch) => {
                      const fullName = `${ch.firstName || ''} ${ch.lastName || ''}`.trim() || 'Personaje';
                      const canDelete = canDeleteRecord(ch);
                      return (
                        <div
                          key={ch.id}
                          className="bg-white border border-gray-300 rounded-[10px] p-4 space-y-2 hover:border-[#134038] transition-colors relative"
                        >
                          <Link
                            href={`/characters/${ch.id}/edit`}
                            className="absolute inset-0 z-0 rounded-[10px]"
                            aria-label={`Ver o editar ${fullName}`}
                          />
                          <div className="relative z-20 flex items-center justify-between gap-2 pointer-events-none">
                            <h4 className="font-bold text-gray-900 text-sm truncate">
                              {fullName}
                            </h4>
                            <div className="flex items-center gap-1 shrink-0 pointer-events-auto">
                              {isDummyRecord(ch) && (
                                <span className="text-[10px] font-bold uppercase text-gray-950 bg-[#F9B233] px-1.5 py-0.5 rounded-md">
                                  Ejemplo
                                </span>
                              )}
                              <span className="text-[10px] font-bold uppercase text-[#A3195B] bg-[#A3195B]/10 px-2 py-0.5 rounded-md">
                                {ch.roleInStory || 'Personaje'}
                              </span>
                              <ResourceActionsMenu
                                editHref={`/characters/${ch.id}/edit`}
                                editLabel={canDelete ? 'Editar personaje' : 'Ver ejemplo'}
                                canDelete={canDelete}
                                ariaLabel={`Opciones de ${fullName}`}
                                onDelete={() => {
                                  setDeleteResourceError(null);
                                  setDeleteState({ resourceType: 'personaje', item: ch });
                                }}
                              />
                            </div>
                          </div>
                          <p className="relative z-10 text-xs text-gray-600 line-clamp-2 pointer-events-none">
                            {ch.description || 'Sin descripción.'}
                          </p>
                        </div>
                      );
                    })}
                  </div>
                )
              )}

              {/* Lugares */}
              {workspaceSubTab === 'lugares' && (
                myPlaces.length === 0 ? (
                  <div className="bg-white border border-gray-300 rounded-[10px] p-8 text-center text-sm text-gray-600">
                    Aún no creaste ningún lugar.
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                    {myPlaces.map((pl) => {
                      const canDelete = canDeleteRecord(pl);
                      return (
                        <div
                          key={pl.id}
                          className="bg-white border border-gray-300 rounded-[10px] p-4 space-y-2 hover:border-[#134038] transition-colors relative"
                        >
                          <Link
                            href={`/places/${pl.id}/edit`}
                            className="absolute inset-0 z-0 rounded-[10px]"
                            aria-label={`Ver o editar ${pl.name}`}
                          />
                          <div className="relative z-20 flex items-center justify-between gap-2 pointer-events-none">
                            <h4 className="font-bold text-gray-900 text-sm truncate">{pl.name}</h4>
                            <div className="flex items-center gap-1 shrink-0 pointer-events-auto">
                              {isDummyRecord(pl) && (
                                <span className="text-[10px] font-bold uppercase text-gray-950 bg-[#F9B233] px-1.5 py-0.5 rounded-md">
                                  Ejemplo
                                </span>
                              )}
                              <span className="text-[10px] font-bold text-gray-500">
                                {pl.location}
                              </span>
                              <ResourceActionsMenu
                                editHref={`/places/${pl.id}/edit`}
                                editLabel={canDelete ? 'Editar lugar' : 'Ver ejemplo'}
                                canDelete={canDelete}
                                ariaLabel={`Opciones de ${pl.name}`}
                                onDelete={() => {
                                  setDeleteResourceError(null);
                                  setDeleteState({ resourceType: 'lugar', item: pl });
                                }}
                              />
                            </div>
                          </div>
                          <p className="relative z-10 text-xs text-gray-600 line-clamp-2 pointer-events-none">
                            {pl.description || 'Sin descripción.'}
                          </p>
                        </div>
                      );
                    })}
                  </div>
                )
              )}

              {/* Objetos */}
              {workspaceSubTab === 'objetos' && (
                myObjects.length === 0 ? (
                  <div className="bg-white border border-gray-300 rounded-[10px] p-8 text-center text-sm text-gray-600">
                    Aún no creaste ningún objeto.
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                    {myObjects.map((ob) => {
                      const canDelete = canDeleteRecord(ob);
                      return (
                        <div
                          key={ob.id}
                          className="bg-white border border-gray-300 rounded-[10px] p-4 space-y-2 hover:border-[#134038] transition-colors relative"
                        >
                          <Link
                            href={`/objects/${ob.id}/edit`}
                            className="absolute inset-0 z-0 rounded-[10px]"
                            aria-label={`Ver o editar ${ob.name}`}
                          />
                          <div className="relative z-20 flex items-center justify-between gap-2 pointer-events-none">
                            <h4 className="font-bold text-gray-900 text-sm truncate">{ob.name}</h4>
                            <div className="flex items-center gap-1 shrink-0 pointer-events-auto">
                              {isDummyRecord(ob) && (
                                <span className="text-[10px] font-bold uppercase text-gray-950 bg-[#F9B233] px-1.5 py-0.5 rounded-md">
                                  Ejemplo
                                </span>
                              )}
                              <span className="text-[10px] font-bold text-gray-500">
                                {ob.location}
                              </span>
                              <ResourceActionsMenu
                                editHref={`/objects/${ob.id}/edit`}
                                editLabel={canDelete ? 'Editar objeto' : 'Ver ejemplo'}
                                canDelete={canDelete}
                                ariaLabel={`Opciones de ${ob.name}`}
                                onDelete={() => {
                                  setDeleteResourceError(null);
                                  setDeleteState({ resourceType: 'objeto', item: ob });
                                }}
                              />
                            </div>
                          </div>
                          <p className="relative z-10 text-xs text-gray-600 line-clamp-2 pointer-events-none">
                            {ob.description || 'Sin descripción.'}
                          </p>
                        </div>
                      );
                    })}
                  </div>
                )
              )}

              {/* Notas */}
              {workspaceSubTab === 'notas' && (
                notes.length === 0 ? (
                  <div className="bg-white border border-gray-300 rounded-[10px] p-8 text-center text-sm text-gray-600">
                    No tenés notas rápidas guardadas todavía.
                  </div>
                ) : (
                  <div className="space-y-3">
                    {notes.map((noteText, idx) => (
                      <div
                        key={idx}
                        className="bg-white border border-gray-300 rounded-[10px] p-4 flex items-start justify-between gap-4"
                      >
                        <p className="text-sm text-gray-800 leading-relaxed">
                          {noteText}
                        </p>
                        <button
                          type="button"
                          onClick={() => {
                            const updated = notes.filter((_, i) => i !== idx);
                            saveNotes(updated);
                          }}
                          className="text-xs text-gray-400 hover:text-red-600 p-1 rounded-md cursor-pointer"
                          title="Eliminar nota"
                        >
                          ✕
                        </button>
                      </div>
                    ))}
                  </div>
                )
              )}
            </div>
          )}
        </div>
      )}

      {/* Tab 4: Mi Plan */}
      {currentTab === 'plan' && (
        <div className="space-y-6">
          {!isAuthenticated ? (
            <div className="bg-white border border-gray-300 rounded-[10px] p-12 text-center space-y-4">
              <UserIcon className="w-12 h-12 mx-auto text-gray-400" />
              <h3 className="text-lg font-bold text-gray-900">
                Información de suscripción privada
              </h3>
              <p className="text-sm text-gray-600 max-w-md mx-auto">
                Iniciá sesión para consultar el estado de tu plan, tus límites de creación y el uso de tu cuenta.
              </p>
              <button
                type="button"
                onClick={() => router.push('/register')}
                className="px-6 py-2.5 bg-[#A3195B] hover:bg-[#8e154f] text-white text-xs font-semibold uppercase tracking-wider rounded-lg cursor-pointer"
              >
                Iniciar sesión
              </button>
            </div>
          ) : (
            <div className="space-y-6">
              {/* Loading state while verifying subscription */}
              {isLoadingSubscription && !planTier ? (
                <div className="bg-white border border-gray-300 rounded-[10px] p-8 text-center space-y-3">
                  <div className="inline-block w-6 h-6 border-2 border-[#134038] border-t-transparent rounded-full animate-spin" />
                  <p className="text-sm font-semibold text-gray-800">
                    Consultando el estado de tu suscripción en Supabase...
                  </p>
                  <p className="text-xs text-gray-500">
                    Esto tomará solo un momento.
                  </p>
                </div>
              ) : subscriptionError ? (
                <div className="bg-amber-50 border-l-4 border-amber-600 rounded-[10px] p-6 space-y-3">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <h4 className="text-base font-bold text-amber-900">
                      No se pudo verificar tu suscripción
                    </h4>
                    <button
                      type="button"
                      onClick={retrySubscription}
                      disabled={isLoadingSubscription}
                      className="px-4 py-2 bg-amber-700 hover:bg-amber-800 text-white text-xs font-semibold uppercase tracking-wider rounded-lg cursor-pointer disabled:opacity-50 self-start sm:self-auto"
                    >
                      {isLoadingSubscription ? 'Reintentando...' : 'Reintentar'}
                    </button>
                  </div>
                  <p className="text-xs text-amber-800 leading-relaxed">
                    Ocurrió un problema al consultar tu suscripción en Supabase ({subscriptionError}).
                    No podemos confirmar el plan activo en este momento. Hacé clic en Reintentar para volver a consultar.
                  </p>
                </div>
              ) : (
                <>
                  {/* Error banner if plan limits query failed */}
                  {limitsError && (
                    <div className="bg-amber-50 border-l-4 border-amber-600 rounded-lg p-4 flex items-center justify-between gap-3">
                      <p className="text-xs text-amber-900">{limitsError}</p>
                      <button
                        type="button"
                        onClick={retrySubscription}
                        className="px-3 py-1 bg-amber-700 text-white text-xs font-semibold uppercase rounded-lg cursor-pointer shrink-0"
                      >
                        Reintentar
                      </button>
                    </div>
                  )}

                  {/* Resource Limits & Usage Cards */}
                  <div className="space-y-3">
                    <div className="flex items-center justify-between">
                      <div>
                        <h3 className="text-base font-bold text-gray-900 tracking-tight">
                          Uso de Recursos y Límites
                        </h3>
                        <p className="text-xs text-gray-600">
                          Monitoreo en tiempo real de los elementos creados con tu cuenta.
                        </p>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                      {[
                        {
                          key: 'stories',
                          label: 'Historias',
                          desc: 'Obras narrativas creadas',
                          link: '/stories/create',
                        },
                        {
                          key: 'characters',
                          label: 'Personajes',
                          desc: 'Fichas de personajes creadas',
                          link: '/characters/create',
                        },
                        {
                          key: 'places',
                          label: 'Lugares',
                          desc: 'Escenarios y locaciones',
                          link: '/places/create',
                        },
                        {
                          key: 'objects',
                          label: 'Objetos',
                          desc: 'Artefactos y elementos clave',
                          link: '/objects/create',
                        },
                        {
                          key: 'notes',
                          label: 'Notas Rápidas',
                          desc: 'Apuntes en borrador (local)',
                          action: () => {
                            setNoteModalError(null);
                            setShowNotesModal(true);
                          },
                          actionLabel: '+ Crear nota',
                        },
                        {
                          key: 'folders',
                          label: 'Carpetas',
                          desc: 'Agrupaciones de contenido personalizadas',
                          action: () => {
                            setFolderModalError(null);
                            setShowFolderModal(true);
                          },
                          actionLabel: '+ Gestionar carpetas',
                        },
                      ].map((res) => {
                        const status = checkResourceLimit(res.key);
                        const hasNumericLimit = typeof status.limit === 'number' && status.limit > 0;
                        const percent = hasNumericLimit
                          ? Math.min(100, Math.round((status.currentUsage / status.limit) * 100))
                          : 0;

                        return (
                          <div
                            key={res.key}
                            className={`bg-white border rounded-[10px] p-4 space-y-3 flex flex-col justify-between ${
                              status.isAtLimit
                                ? 'border-[#A3195B] ring-1 ring-[#A3195B]'
                                : status.isNearLimit
                                ? 'border-[#F9B233]'
                                : 'border-gray-300'
                            }`}
                          >
                            <div className="space-y-1">
                              <div className="flex items-center justify-between">
                                <span className="font-bold text-sm text-gray-900">
                                  {res.label}
                                </span>
                                {status.isAtLimit ? (
                                  <span className="px-2 py-0.5 bg-[#A3195B] text-white text-[9px] font-bold uppercase tracking-wider rounded-md">
                                    Límite alcanzado
                                  </span>
                                ) : status.isNearLimit ? (
                                  <span className="px-2 py-0.5 bg-[#F9B233] text-gray-950 text-[9px] font-bold uppercase tracking-wider rounded-md">
                                    Próximo al límite
                                  </span>
                                ) : (
                                  <span className="px-2 py-0.5 bg-gray-100 text-gray-700 text-[9px] font-semibold uppercase tracking-wider rounded-md">
                                    Disponible
                                  </span>
                                )}
                              </div>
                              <p className="text-[11px] text-gray-500">{res.desc}</p>
                            </div>

                            {/* Counter and Progress bar */}
                            <div className="space-y-1.5">
                              <div className="flex items-baseline justify-between text-xs">
                                <span className="font-semibold text-gray-700">Utilizados</span>
                                <span className="font-bold text-gray-900">
                                  {status.currentUsage}{' '}
                                  <span className="text-gray-500 font-normal">
                                    / {hasNumericLimit ? status.limit : '—'}
                                  </span>
                                </span>
                              </div>

                              <div className="w-full h-2 bg-gray-200 rounded-md overflow-hidden">
                                <div
                                  className="h-full rounded-md transition-all duration-300"
                                  style={{
                                    width: `${percent}%`,
                                    backgroundColor: status.isAtLimit
                                      ? '#A3195B'
                                      : status.isNearLimit
                                      ? '#F9B233'
                                      : '#134038',
                                  }}
                                />
                              </div>

                              <div className="text-[10px] text-gray-500 flex justify-between">
                                <span>{hasNumericLimit ? `${percent}% del plan` : 'Sin límite cargado'}</span>
                                <span>
                                  {typeof status.remaining === 'number'
                                    ? `${status.remaining} disponibles`
                                    : '—'}
                                </span>
                              </div>
                            </div>

                            {/* Action or Alert */}
                            <div className="pt-2 border-t border-gray-100 flex items-center justify-between">
                              {status.isAtLimit ? (
                                isPremium ? (
                                  <span className="text-[11px] font-semibold text-[#A3195B]">
                                    Límite del plan Premium alcanzado
                                  </span>
                                ) : (
                                  <Link
                                    href="/premium"
                                    className="text-[11px] font-bold text-[#A3195B] hover:underline"
                                  >
                                    Aumentar límite con Premium →
                                  </Link>
                                )
                              ) : res.link ? (
                                <Link
                                  href={res.link}
                                  className="text-[11px] font-semibold text-[#134038] hover:underline"
                                >
                                  + Crear {res.label.toLowerCase()}
                                </Link>
                              ) : res.action ? (
                                <button
                                  type="button"
                                  onClick={res.action}
                                  className="text-[11px] font-semibold text-[#134038] hover:underline cursor-pointer"
                                >
                                  {res.actionLabel || '+ Crear'}
                                </button>
                              ) : (
                                <span className="text-[10px] text-gray-400">Espacio local</span>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {/* Upgrade Banner in Plan Tab */}
                  {!isPremium && (
                    <div className="bg-[#134038] text-white rounded-[10px] p-6 space-y-4">
                      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                        <div className="space-y-1">
                          <span className="text-[10px] uppercase font-bold tracking-widest text-[#F9B233]">
                            Multiplicá tu creatividad
                          </span>
                          <h4 className="text-xl font-bold tracking-tight">
                            ¿Necesitás más historias o personajes para tus mundos?
                          </h4>
                          <p className="text-xs text-gray-200 max-w-xl leading-relaxed">
                            {typeof allPlanLimits?.premium?.stories === 'number'
                              ? `Con RootShelf Premium pasás a ${allPlanLimits.premium.stories} historias, ${allPlanLimits.premium.characters ?? '—'} personajes, ${allPlanLimits.premium.objects ?? '—'} objetos, ${allPlanLimits.premium.places ?? '—'} lugares y ${allPlanLimits.premium.notes ?? '—'} notas, manteniendo todas tus obras sincronizadas y seguras.`
                              : 'Con RootShelf Premium ampliás significativamente tus límites de creación, manteniendo todas tus obras sincronizadas y seguras.'}
                          </p>
                        </div>

                        <Link
                          href="/premium"
                          className="px-6 py-3 bg-[#A3195B] hover:bg-[#8e154f] text-white text-xs font-bold uppercase tracking-wider rounded-lg text-center shrink-0 cursor-pointer shadow-md"
                        >
                          Ver Planes y Beneficios
                        </Link>
                      </div>
                    </div>
                  )}
                </>
              )}
            </div>
          )}
        </div>
      )}

      {/* Modal Nueva Nota */}
      {showNotesModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="bg-white max-w-md w-full border-2 border-[#134038] rounded-[10px] p-6 space-y-4">
            <h3 className="text-lg font-bold text-gray-900">Nueva Nota Rápida</h3>
            <textarea
              rows={4}
              value={newNote}
              onChange={(e) => setNewNote(e.target.value)}
              placeholder="Escribe tus ideas de argumento, diálogos o detalles del mundo..."
              className="w-full p-3 bg-white border border-gray-300 rounded-lg text-sm focus:outline-none focus:border-[#134038]"
            />
            {noteModalError && (
              <p className="text-xs text-red-700 font-semibold">{noteModalError}</p>
            )}
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  setNewNote('');
                  setNoteModalError(null);
                  setShowNotesModal(false);
                }}
                className="px-4 py-1.5 bg-gray-200 text-gray-800 text-xs font-semibold rounded-lg cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={() => {
                  if (newNote.trim()) {
                    setNoteModalError(null);
                    const check = checkResourceLimit('notes');
                    if (!check.canCreate) {
                      setShowNotesModal(false);
                      openPlanLimitModal('notes');
                      return;
                    }
                    const res = saveNotes([...notes, newNote.trim()]);
                    if (!res?.success) {
                      if (res?.limitReached) {
                        setShowNotesModal(false);
                      } else {
                        setNoteModalError(res?.error || 'No se pudo guardar la nota.');
                      }
                      return;
                    }
                    setNewNote('');
                    setShowNotesModal(false);
                  }
                }}
                className="px-4 py-1.5 bg-[#A3195B] text-white text-xs font-semibold uppercase tracking-wider rounded-lg cursor-pointer"
              >
                Guardar Nota
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Gestionar Carpetas Personalizadas */}
      {showFolderModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="bg-white max-w-lg w-full border-2 border-[#134038] rounded-[10px] p-6 space-y-4 max-h-[85vh] flex flex-col">
            <div className="flex items-center justify-between border-b pb-2">
              <h3 className="text-lg font-bold text-gray-900">Carpetas Personalizadas</h3>
              <button
                type="button"
                onClick={() => {
                  setFolderModalError(null);
                  setNewFolderName('');
                  setShowFolderModal(false);
                }}
                className="text-gray-400 hover:text-black font-bold text-lg px-1.5 rounded-md cursor-pointer"
              >
                ✕
              </button>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                setFolderModalError(null);
                const trimmed = newFolderName.trim();
                if (!trimmed) return;

                const check = checkResourceLimit('folders');
                if (!check.canCreate) {
                  if (check.reason === 'limit_reached') {
                    setShowFolderModal(false);
                    openPlanLimitModal('folders');
                  } else {
                    setFolderModalError('No se pudo verificar el límite de carpetas.');
                  }
                  return;
                }

                const newFolder = {
                  id: `folder-${Date.now()}`,
                  name: trimmed,
                  type: newFolderType,
                };

                const res = saveFolders([...folders, newFolder]);
                if (!res?.success) {
                  if (res?.limitReached) {
                    setShowFolderModal(false);
                  } else {
                    setFolderModalError(res?.error || 'No se pudo crear la carpeta.');
                  }
                  return;
                }

                setNewFolderName('');
              }}
              className="space-y-3"
            >
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <input
                  type="text"
                  value={newFolderName}
                  onChange={(e) => setNewFolderName(e.target.value)}
                  placeholder="Nombre de carpeta..."
                  className="sm:col-span-2 h-9 px-3 border border-gray-300 rounded-lg text-sm focus:outline-none focus:border-[#134038]"
                />
                <select
                  value={newFolderType}
                  onChange={(e) => setNewFolderType(e.target.value)}
                  className="h-9 px-2 border border-gray-300 rounded-lg text-xs font-semibold text-gray-800 focus:outline-none focus:border-[#134038]"
                >
                  <option value="characters">Personajes</option>
                  <option value="places">Lugares</option>
                  <option value="objects">Objetos</option>
                </select>
              </div>
              {folderModalError && (
                <p className="text-xs text-red-700 font-semibold">{folderModalError}</p>
              )}
              <button
                type="submit"
                className="w-full py-2 bg-[#A3195B] hover:bg-[#8e154f] text-white text-xs font-bold uppercase tracking-wider rounded-lg cursor-pointer"
              >
                + Crear Carpeta
              </button>
            </form>

            <div className="flex-1 overflow-y-auto space-y-2 border-t pt-3">
              {customFolders.length === 0 ? (
                <p className="text-xs text-gray-500 text-center py-4">
                  Todavía no creaste carpetas personalizadas (las carpetas predeterminadas no consumen espacio de tu plan).
                </p>
              ) : (
                customFolders.map((f) => (
                  <div
                    key={f.id}
                    className="flex items-center justify-between border border-gray-200 rounded-lg px-3 py-2 text-sm"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="font-semibold text-gray-900 truncate">{f.name}</span>
                      <span className="px-2 py-0.5 bg-gray-100 text-gray-600 text-[10px] font-bold uppercase rounded-md">
                        {f.type === 'characters'
                          ? 'Personajes'
                          : f.type === 'places'
                          ? 'Lugares'
                          : 'Objetos'}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setFolderModalError(null);
                        saveFolders(folders.filter((item) => item.id !== f.id));
                      }}
                      className="text-xs text-red-600 hover:text-red-800 font-semibold rounded-md cursor-pointer px-2 py-1"
                    >
                      Eliminar
                    </button>
                  </div>
                ))
              )}
            </div>

            <div className="pt-2 border-t flex justify-end">
              <button
                type="button"
                onClick={() => {
                  setFolderModalError(null);
                  setShowFolderModal(false);
                }}
                className="px-4 py-1.5 bg-[#134038] text-white text-xs font-semibold uppercase tracking-wider rounded-lg cursor-pointer"
              >
                Cerrar
              </button>
            </div>
          </div>
        </div>
      )}

      <DeleteConfirmModal
        isOpen={Boolean(deleteState)}
        resourceType={deleteState?.resourceType || 'historia'}
        resourceName={
          deleteState?.resourceType === 'personaje'
            ? `${deleteState?.item?.firstName || ''} ${deleteState?.item?.lastName || ''}`.trim()
            : deleteState?.resourceType === 'historia'
            ? deleteState?.item?.title || ''
            : deleteState?.item?.name || ''
        }
        chapterCount={
          deleteState?.resourceType === 'historia'
            ? deleteState?.item?.chapters?.length || 0
            : 0
        }
        linkedStories={
          deleteState?.item && deleteState.resourceType !== 'historia'
            ? getLinkedStories(
                deleteState.resourceType === 'personaje'
                  ? 'character'
                  : deleteState.resourceType === 'lugar'
                  ? 'place'
                  : 'object',
                deleteState.item
              )
            : []
        }
        isDeleting={isDeletingResource}
        error={deleteResourceError}
        onConfirm={handleConfirmResourceDelete}
        onCancel={() => {
          if (!isDeletingResource) {
            setDeleteState(null);
            setDeleteResourceError(null);
          }
        }}
      />
    </div>
  );
}

export default function ProfilePage() {
  return (
    <Suspense fallback={<div className="p-12 text-center text-gray-500">Cargando perfil...</div>}>
      <ProfileContent />
    </Suspense>
  );
}

