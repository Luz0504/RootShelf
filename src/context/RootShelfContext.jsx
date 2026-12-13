
'use client';

import React, { createContext, useContext, useState, useEffect, useCallback, useMemo, useRef } from 'react';
import {
  initialStories,
  initialFolders,
  initialCharacters,
  initialPlaces,
  initialObjects,
} from '../data/mockData';
import {
  supabase,
  isSupabaseConfigured,
  isUUID,
  DUMMY_AUTHOR_ID,
  isDummyRecord,
  isSharedDummyRecord,
  formatProfile,
  toDbProfile,
  formatStory,
  toDbStory,
  formatChapter,
  toDbChapter,
  formatCharacter,
  toDbCharacter,
  formatPlace,
  toDbPlace,
  formatObject,
  toDbObject,
} from '../lib/supabase';

const RootShelfContext = createContext(null);

const DEFAULT_NOTES = [
  'Investigar sobre los dialectos de las tribus del este para el capítulo 5.',
  'Revisar la coherencia temporal de la dinastía Vance.',
  'Diseñar el mapa de las cuevas de raíz antes de publicar.',
];

export const INITIAL_FOLDER_IDS = new Set(initialFolders.map((f) => f.id));

const deduplicateById = (items) => {
  if (!Array.isArray(items)) return [];
  const seen = new Set();
  const result = [];
  for (const item of items) {
    if (!item || !item.id) continue;
    const key = String(item.id);
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(item);
  }
  return result;
};

const filterWorkspaceItems = (items, activeUserId = null) => {
  if (!Array.isArray(items)) return [];
  return deduplicateById(items).filter((item) => {
    const ownedByActiveUser = Boolean(
      activeUserId && item.authorId && String(item.authorId) === String(activeUserId)
    );
    return ownedByActiveUser || isDummyRecord(item);
  });
};

const countWorkspaceItems = (items, activeUserId = null) =>
  filterWorkspaceItems(items, activeUserId).length;

const countUniqueDbIds = (rows) => {
  if (!Array.isArray(rows)) return 0;
  return new Set(rows.map((row) => String(row.id))).size;
};

const getNotesStorageKey = (userId) =>
  userId ? `rootshelf_notes_data_${userId}` : 'rootshelf_notes_data_guest';

const getFoldersStorageKey = (userId) =>
  userId ? `rootshelf_folders_data_${userId}` : 'rootshelf_folders_data_guest';

const countCustomFolders = (folderList) => {
  if (!Array.isArray(folderList)) return 0;
  return folderList.filter((f) => f && !INITIAL_FOLDER_IDS.has(f.id)).length;
};

const OFFLINE_FALLBACK_LIMITS = {
  free: {
    stories: 2,
    characters: 5,
    places: 3,
    objects: 5,
    notes: 10,
    folders: 3,
  },
  premium: {
    stories: 20,
    characters: 100,
    places: 50,
    objects: 100,
    notes: 500,
    folders: 30,
  },
};

export function RootShelfProvider({ children }) {
  const [isMounted, setIsMounted] = useState(false);
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState(null);
  const [profileError, setProfileError] = useState(null);
  const [dbLoading, setDbLoading] = useState(false);

  const [currentUser, setCurrentUser] = useState(null);

  const [showAuthPrompt, setShowAuthPrompt] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');

  // Collections state
  const [stories, setStories] = useState(initialStories);
  const [characters, setCharacters] = useState(initialCharacters);
  const [places, setPlaces] = useState(initialPlaces);
  const [objects, setObjects] = useState(initialObjects);
  const [folders, setFolders] = useState(initialFolders);
  const [notes, setNotes] = useState([]);
  const [favorites, setFavorites] = useState([]);
  const [pendingFavoriteIds, setPendingFavoriteIds] = useState([]);
  const [readingProgress, setReadingProgress] = useState({});

  // Subscription and Freemium state (single source of truth)
  const supabaseEnabled = isSupabaseConfigured();
  const [subscription, setSubscription] = useState(null);
  const [hasLoadedSubscription, setHasLoadedSubscription] = useState(!supabaseEnabled);
  const [isLoadingSubscription, setIsLoadingSubscription] = useState(supabaseEnabled);
  const [isRefreshingSubscription, setIsRefreshingSubscription] = useState(false);
  const [subscriptionError, setSubscriptionError] = useState(null);

  const [allPlanLimits, setAllPlanLimits] = useState(() =>
    supabaseEnabled ? { free: {}, premium: {} } : OFFLINE_FALLBACK_LIMITS
  );
  const [limitsLoading, setLimitsLoading] = useState(supabaseEnabled);
  const [limitsError, setLimitsError] = useState(null);

  const [userUsage, setUserUsage] = useState({
    stories: 0,
    characters: 0,
    places: 0,
    objects: 0,
    notes: 0,
    folders: 0,
  });

  // Refs to prevent stale async responses from overwriting newer user sessions
  const activeUserIdRef = useRef(null);
  const hasLoadedSubscriptionRef = useRef(!supabaseEnabled);
  const subRequestSeqRef = useRef(0);
  const dataRequestSeqRef = useRef(0);
  const lastAutoRefreshRef = useRef(0);
  const ensuredProfileUserIdRef = useRef(null);
  const pendingFavoritesRef = useRef(new Set());
  const favoritesRef = useRef([]);

  useEffect(() => {
    favoritesRef.current = favorites;
  }, [favorites]);

  useEffect(() => {
    hasLoadedSubscriptionRef.current = hasLoadedSubscription;
  }, [hasLoadedSubscription]);

  const [planLimitModal, setPlanLimitModal] = useState({
    isOpen: false,
    resourceKey: 'stories',
  });

  const openPlanLimitModal = useCallback((resourceKey = 'stories') => {
    setPlanLimitModal({ isOpen: true, resourceKey });
  }, []);

  const closePlanLimitModal = useCallback(() => {
    setPlanLimitModal((prev) => ({ ...prev, isOpen: false }));
  }, []);

  // Derived subscription state (single source of truth)
  const planTier = useMemo(() => {
    if (!isAuthenticated || !currentUser?.id) return null;
    if (isLoadingSubscription && !hasLoadedSubscription) return null;
    if (subscriptionError) return null;
    if (!subscription) {
      return hasLoadedSubscription ? 'free' : null;
    }
    return subscription.plan_tier === 'premium' ? 'premium' : 'free';
  }, [
    isAuthenticated,
    currentUser?.id,
    isLoadingSubscription,
    hasLoadedSubscription,
    subscriptionError,
    subscription,
  ]);

  const subscriptionStatus = useMemo(() => {
    if (!isAuthenticated || !currentUser?.id) return null;
    if (isLoadingSubscription && !hasLoadedSubscription) return null;
    if (subscriptionError) return null;
    if (!subscription) {
      return hasLoadedSubscription ? 'active' : null;
    }
    return subscription.status || 'active';
  }, [
    isAuthenticated,
    currentUser?.id,
    isLoadingSubscription,
    hasLoadedSubscription,
    subscriptionError,
    subscription,
  ]);

  const isPremium = useMemo(() => {
    return Boolean(
      isAuthenticated &&
        !subscriptionError &&
        planTier === 'premium' &&
        subscriptionStatus === 'active'
    );
  }, [isAuthenticated, subscriptionError, planTier, subscriptionStatus]);

  const planLimits = useMemo(() => {
    if (!isAuthenticated || !planTier) return {};
    const tierKey = isPremium ? 'premium' : 'free';
    return allPlanLimits[tierKey] || {};
  }, [isAuthenticated, planTier, isPremium, allPlanLimits]);

  // Per-user local workspace helpers (folders & notes isolated per userId)
  const loadUserLocalWorkspace = useCallback((userId) => {
    if (typeof window === 'undefined') return;

    if (!userId) {
      const guestNotes = !isSupabaseConfigured() ? DEFAULT_NOTES : [];
      setFolders(initialFolders);
      setNotes(guestNotes);
      setUserUsage((prev) => ({
        ...prev,
        notes: !isSupabaseConfigured() ? guestNotes.length : 0,
        folders: 0,
      }));
      return;
    }

    let resolvedNotes = [];
    let resolvedFolders = initialFolders;

    try {
      const rawNotes = localStorage.getItem(getNotesStorageKey(userId));
      if (rawNotes) {
        const parsed = JSON.parse(rawNotes);
        if (Array.isArray(parsed)) {
          resolvedNotes = parsed;
        }
      }
    } catch (e) {}

    try {
      const rawFolders = localStorage.getItem(getFoldersStorageKey(userId));
      if (rawFolders) {
        const parsed = JSON.parse(rawFolders);
        if (Array.isArray(parsed)) {
          // Ensure built-in preset folders remain available and append user custom folders
          const customOnly = parsed.filter((f) => f && f.id && !INITIAL_FOLDER_IDS.has(f.id));
          resolvedFolders = [...initialFolders, ...customOnly];
        }
      }
    } catch (e) {}

    setNotes(resolvedNotes);
    setFolders(resolvedFolders);
    setUserUsage((prev) => ({
      ...prev,
      notes: resolvedNotes.length,
      folders: countCustomFolders(resolvedFolders),
    }));
  }, []);

  const resetUserLocalWorkspace = useCallback(() => {
    setFolders(initialFolders);
    setNotes(!isSupabaseConfigured() ? DEFAULT_NOTES : []);
    setUserUsage({
      stories: 0,
      characters: 0,
      places: 0,
      objects: 0,
      notes: 0,
      folders: 0,
    });
  }, []);

  // Ensure authenticated user has a row in public.profiles without overwriting existing data
  const ensureUserProfile = useCallback(async (user) => {
    if (!isSupabaseConfigured() || !supabase || !user?.id || !isUUID(user.id)) {
      return { profile: null, error: null };
    }

    try {
      const { data: existingProfile, error: selectErr } = await supabase
        .from('profiles')
        .select('*')
        .eq('id', user.id)
        .maybeSingle();

      if (selectErr) {
        console.error('Error checking profile in Supabase:', selectErr);
        return {
          profile: null,
          error: selectErr.message || 'No se pudo verificar tu perfil de usuario.',
        };
      }

      if (existingProfile) {
        ensuredProfileUserIdRef.current = user.id;
        setProfileError(null);
        return { profile: existingProfile, error: null };
      }

      const meta = user.user_metadata || {};
      const baseUsername =
        (meta.username || (user.email ? user.email.split('@')[0] : '') || `usuario_${user.id.slice(0, 6)}`)
          .trim() || `usuario_${user.id.slice(0, 6)}`;
      const displayName =
        meta.full_name ||
        [meta.first_name, meta.last_name].filter(Boolean).join(' ').trim() ||
        baseUsername;

      const buildPayload = (usernameVal) =>
        toDbProfile({
          id: user.id,
          username: usernameVal,
          displayName,
          avatar: meta.avatar_url || '',
          bio: meta.bio || 'Lector y creador de historias en RootShelf.',
          status: meta.status || 'Disponible',
        });

      let { data: createdProfile, error: insertErr } = await supabase
        .from('profiles')
        .upsert(buildPayload(baseUsername), {
          onConflict: 'id',
          ignoreDuplicates: true,
        })
        .select('*')
        .maybeSingle();

      // Retry once with unique suffix if username collides with another existing profile
      if (insertErr && (insertErr.code === '23505' || insertErr.message?.toLowerCase().includes('username'))) {
        const fallbackUsername = `${baseUsername}_${user.id.slice(0, 4)}`;
        const retryRes = await supabase
          .from('profiles')
          .upsert(buildPayload(fallbackUsername), {
            onConflict: 'id',
            ignoreDuplicates: true,
          })
          .select('*')
          .maybeSingle();
        createdProfile = retryRes.data;
        insertErr = retryRes.error;
      }

      if (insertErr) {
        console.error('Error creating missing profile in Supabase:', insertErr);
        const msg =
          insertErr.message || 'No se pudo inicializar tu perfil en la base de datos.';
        setProfileError(msg);
        return { profile: null, error: msg };
      }

      // If ignoreDuplicates skipped insert because trigger created row concurrently, re-fetch
      if (!createdProfile) {
        const { data: refetchedProfile, error: refetchErr } = await supabase
          .from('profiles')
          .select('*')
          .eq('id', user.id)
          .maybeSingle();

        if (refetchErr || !refetchedProfile) {
          const msg =
            refetchErr?.message || 'Tu cuenta no tiene un perfil inicializado en Supabase.';
          setProfileError(msg);
          return { profile: null, error: msg };
        }
        createdProfile = refetchedProfile;
      }

      ensuredProfileUserIdRef.current = user.id;
      setProfileError(null);
      return { profile: createdProfile, error: null };
    } catch (err) {
      const msg = err?.message || 'Error al verificar el perfil del usuario.';
      setProfileError(msg);
      return { profile: null, error: msg };
    }
  }, []);

  // 1. Initial LocalStorage Restoration (only in offline mode; Supabase mode loads per-user on auth)
  useEffect(() => {
    try {
      if (!isSupabaseConfigured()) {
        const activeSession = localStorage.getItem('rootshelf_session_active') === 'true';
        setIsAuthenticated(activeSession);

        let offlineUserId = null;
        if (activeSession) {
          const savedUserId = localStorage.getItem('rootshelf_user_id');
          const savedUsername = localStorage.getItem('rootshelf_username') || 'Usuario';
          const savedEmail = localStorage.getItem('rootshelf_useremail') || '';
          const savedBio = localStorage.getItem('rootshelf_userbio') || 'Lector y creador de historias en RootShelf.';
          const savedStatus = localStorage.getItem('rootshelf_userstatus') || 'Disponible';
          const savedAvatar = localStorage.getItem('rootshelf_useravatar') || '';

          if (savedUserId) {
            offlineUserId = savedUserId;
            setCurrentUser({
              id: savedUserId,
              username: savedUsername,
              email: savedEmail,
              avatar: savedAvatar,
              bio: savedBio,
              status: savedStatus,
            });
          }
        }

        const savedStoriesRaw = localStorage.getItem('rootshelf_stories_data');
        if (savedStoriesRaw) {
          try {
            const parsed = JSON.parse(savedStoriesRaw);
            if (Array.isArray(parsed) && parsed.length > 0) {
              setStories(parsed);
            }
          } catch (e) {}
        }

        const savedChars = localStorage.getItem('rootshelf_characters_data');
        if (savedChars) {
          try {
            const parsed = JSON.parse(savedChars);
            if (Array.isArray(parsed)) setCharacters(parsed);
          } catch (e) {}
        }

        const savedPlaces = localStorage.getItem('rootshelf_places_data');
        if (savedPlaces) {
          try {
            const parsed = JSON.parse(savedPlaces);
            if (Array.isArray(parsed)) setPlaces(parsed);
          } catch (e) {}
        }

        const savedObjects = localStorage.getItem('rootshelf_objects_data');
        if (savedObjects) {
          try {
            const parsed = JSON.parse(savedObjects);
            if (Array.isArray(parsed)) setObjects(parsed);
          } catch (e) {}
        }

        const savedFavorites = localStorage.getItem('rootshelf_favorites_data');
        if (savedFavorites) {
          try {
            const parsed = JSON.parse(savedFavorites);
            if (Array.isArray(parsed)) setFavorites(parsed);
          } catch (e) {}
        }

        const savedProgress = localStorage.getItem('rootshelf_progress_data');
        if (savedProgress) {
          try {
            const parsed = JSON.parse(savedProgress);
            if (parsed && typeof parsed === 'object') {
              setReadingProgress(parsed);
            }
          } catch (e) {}
        }

        loadUserLocalWorkspace(offlineUserId);
      }
    } catch (e) {
      console.warn('LocalStorage error in initialization', e);
    } finally {
      setIsMounted(true);
    }
  }, [loadUserLocalWorkspace]);

  // Single source of truth for subscription + plan limits + usage counts
  const refreshSubscription = useCallback(
    async ({ userId, silent = false, forceLoading = false } = {}) => {
      if (!isSupabaseConfigured() || !supabase) {
        setAllPlanLimits(OFFLINE_FALLBACK_LIMITS);
        setLimitsLoading(false);
        setLimitsError(null);
        setIsLoadingSubscription(false);
        setIsRefreshingSubscription(false);
        setHasLoadedSubscription(true);
        return;
      }

      const targetUserId = userId !== undefined ? userId : activeUserIdRef.current;
      const hasValidUser = Boolean(targetUserId && isUUID(targetUserId));
      const reqSeq = ++subRequestSeqRef.current;

      if (!silent) {
        setLimitsLoading(true);
      }

      if (hasValidUser) {
        if (!silent || forceLoading || !hasLoadedSubscriptionRef.current) {
          setIsLoadingSubscription(true);
        } else {
          setIsRefreshingSubscription(true);
        }
        setSubscriptionError(null);
      } else {
        setSubscription(null);
        setSubscriptionError(null);
        setHasLoadedSubscription(false);
        setIsLoadingSubscription(false);
        setIsRefreshingSubscription(false);
      }

      try {
        // 1. Consultar siempre límites oficiales de subscription_plan_limits (para invitados y autenticados)
        const limitsPromise = supabase.from('subscription_plan_limits').select('*');

        if (!hasValidUser) {
          const { data: limitsData, error: limitsErr } = await limitsPromise;
          if (reqSeq !== subRequestSeqRef.current) return;

          if (limitsErr) {
            console.error('Error loading subscription plan limits:', limitsErr);
            setLimitsError('No se pudieron cargar los límites de los planes.');
          } else if (Array.isArray(limitsData)) {
            const parsedLimits = { free: {}, premium: {} };
            limitsData.forEach((row) => {
              if (parsedLimits[row.plan_tier]) {
                parsedLimits[row.plan_tier][row.resource_key] = row.resource_limit;
              }
            });
            setAllPlanLimits(parsedLimits);
            setLimitsError(null);
          }
          setLimitsLoading(false);
          return;
        }

        // 2. Para usuarios autenticados, consultar límites + suscripción + conteos exactos en paralelo
        const workspaceAuthorIds = Array.from(new Set([targetUserId, DUMMY_AUTHOR_ID]));
        const [limitsResult, subResult, stCount, chRows, plRows, obRows] = await Promise.all([
          limitsPromise,
          supabase
            .from('user_subscriptions')
            .select('*')
            .eq('user_id', targetUserId)
            .maybeSingle(),
          supabase
            .from('stories')
            .select('*', { count: 'exact', head: true })
            .eq('author_id', targetUserId),
          supabase
            .from('characters')
            .select('id')
            .in('author_id', workspaceAuthorIds),
          supabase
            .from('places')
            .select('id')
            .in('author_id', workspaceAuthorIds),
          supabase
            .from('objects')
            .select('id')
            .in('author_id', workspaceAuthorIds),
        ]);

        // Descartar respuesta si cambió el usuario activo o llegó una consulta más reciente
        if (reqSeq !== subRequestSeqRef.current || activeUserIdRef.current !== targetUserId) {
          return;
        }

        const { data: limitsData, error: limitsErr } = limitsResult;
        if (limitsErr) {
          console.error('Error loading subscription plan limits:', limitsErr);
          setLimitsError('No se pudieron cargar los límites de los planes.');
        } else if (Array.isArray(limitsData)) {
          const parsedLimits = { free: {}, premium: {} };
          limitsData.forEach((row) => {
            if (parsedLimits[row.plan_tier]) {
              parsedLimits[row.plan_tier][row.resource_key] = row.resource_limit;
            }
          });
          setAllPlanLimits(parsedLimits);
          setLimitsError(null);
        }
        setLimitsLoading(false);

        const { data: subData, error: subErr } = subResult;
        if (subErr) {
          console.error('Error loading user subscription:', subErr);
          setSubscription(null);
          setSubscriptionError(
            subErr.message || 'No se pudo verificar el estado de tu suscripción.'
          );
          setHasLoadedSubscription(false);
        } else {
          setSubscription(subData || null);
          setSubscriptionError(null);
          setHasLoadedSubscription(true);
        }

        setUserUsage((prev) => ({
          stories: !stCount.error && typeof stCount.count === 'number' ? stCount.count : prev.stories,
          characters: !chRows.error ? countUniqueDbIds(chRows.data) : prev.characters,
          places: !plRows.error ? countUniqueDbIds(plRows.data) : prev.places,
          objects: !obRows.error ? countUniqueDbIds(obRows.data) : prev.objects,
          notes: prev.notes,
          folders: prev.folders,
        }));
      } catch (err) {
        if (reqSeq !== subRequestSeqRef.current) return;
        console.error('Error fetching subscription details:', err);
        setLimitsLoading(false);
        if (hasValidUser && activeUserIdRef.current === targetUserId) {
          setSubscription(null);
          setSubscriptionError(err?.message || 'Error al cargar datos del plan.');
          setHasLoadedSubscription(false);
        }
      } finally {
        if (reqSeq === subRequestSeqRef.current) {
          setIsLoadingSubscription(false);
          setIsRefreshingSubscription(false);
          setLimitsLoading(false);
        }
      }
    },
    []
  );

  // Function to load all content from Supabase as PRIMARY source of truth
  const refreshFromSupabase = useCallback(
    async (activeUserId = null) => {
      if (!isSupabaseConfigured() || !supabase) return;

      const isUserAuthenticated = Boolean(activeUserId && isUUID(activeUserId));
      const normalizedUserId = isUserAuthenticated ? activeUserId : null;
      const dataReqSeq = ++dataRequestSeqRef.current;

      activeUserIdRef.current = normalizedUserId;
      setDbLoading(true);

      // Iniciar la carga de suscripción y límites inmediatamente en paralelo
      const subscriptionPromise = refreshSubscription({
        userId: normalizedUserId,
        forceLoading: isUserAuthenticated && !hasLoadedSubscriptionRef.current,
      });

      try {
        // 1. Historias y capítulos
        let storiesQuery = supabase
          .from('stories')
          .select('*, chapters(*), profiles(username)')
          .order('created_at', { ascending: false });

        if (!isUserAuthenticated) {
          storiesQuery = storiesQuery.eq('status', 'published');
        }

        const { data: dbStories, error: storiesErr } = await storiesQuery;
        if (dataReqSeq !== dataRequestSeqRef.current) return;

        if (storiesErr) {
          console.error('Error loading stories from Supabase:', storiesErr);
        } else {
          const formattedStories = (dbStories || []).map((story) =>
            formatStory(story, story.chapters || [], story.profiles)
          );
          setStories(formattedStories);

          if (typeof window !== 'undefined') {
            localStorage.setItem('rootshelf_stories_data', JSON.stringify(formattedStories));
          }
        }

        // 2. Personajes (propios del usuario activo + ejemplos dummy compartidos, sin otros usuarios reales)
        const { data: dbChars, error: charsErr } = await supabase
          .from('characters')
          .select('*')
          .order('created_at', { ascending: false });
        if (dataReqSeq !== dataRequestSeqRef.current) return;

        if (charsErr) {
          console.error('Error loading characters from Supabase:', charsErr);
        } else {
          const formattedCharacters = filterWorkspaceItems(
            (dbChars || []).map(formatCharacter),
            normalizedUserId
          );
          setCharacters(formattedCharacters);

          if (typeof window !== 'undefined') {
            localStorage.setItem(
              'rootshelf_characters_data',
              JSON.stringify(formattedCharacters)
            );
          }
        }

        // 3. Lugares (propios del usuario activo + ejemplos dummy compartidos, sin otros usuarios reales)
        const { data: dbPlaces, error: placesErr } = await supabase
          .from('places')
          .select('*')
          .order('created_at', { ascending: false });
        if (dataReqSeq !== dataRequestSeqRef.current) return;

        if (placesErr) {
          console.error('Error loading places from Supabase:', placesErr);
        } else {
          const formattedPlaces = filterWorkspaceItems(
            (dbPlaces || []).map(formatPlace),
            normalizedUserId
          );
          setPlaces(formattedPlaces);

          if (typeof window !== 'undefined') {
            localStorage.setItem('rootshelf_places_data', JSON.stringify(formattedPlaces));
          }
        }

        // 4. Objetos (propios del usuario activo + ejemplos dummy compartidos, sin otros usuarios reales)
        const { data: dbObjects, error: objectsErr } = await supabase
          .from('objects')
          .select('*')
          .order('created_at', { ascending: false });
        if (dataReqSeq !== dataRequestSeqRef.current) return;

        if (objectsErr) {
          console.error('Error loading objects from Supabase:', objectsErr);
        } else {
          const formattedObjects = filterWorkspaceItems(
            (dbObjects || []).map(formatObject),
            normalizedUserId
          );
          setObjects(formattedObjects);

          if (typeof window !== 'undefined') {
            localStorage.setItem('rootshelf_objects_data', JSON.stringify(formattedObjects));
          }
        }

        // 5. Favoritos y progreso de lectura (solo autenticados)
        if (isUserAuthenticated) {
          const [favResult, progressResult] = await Promise.all([
            supabase
              .from('favorites')
              .select('story_id, created_at')
              .eq('user_id', normalizedUserId)
              .order('created_at', { ascending: false }),
            supabase.from('reading_progress').select('*').eq('user_id', normalizedUserId),
          ]);
          if (dataReqSeq !== dataRequestSeqRef.current) return;

          if (favResult.error) {
            console.error('Error loading favorites from Supabase:', favResult.error);
          } else {
            const favoriteIds = Array.from(
              new Set(
                (favResult.data || [])
                  .map((favorite) => String(favorite.story_id))
                  .filter(Boolean)
              )
            );
            setFavorites(favoriteIds);

            if (typeof window !== 'undefined') {
              localStorage.setItem('rootshelf_favorites_data', JSON.stringify(favoriteIds));
            }
          }

          if (progressResult.error) {
            console.error('Error loading reading progress from Supabase:', progressResult.error);
          } else {
            const progressMap = {};
            (progressResult.data || []).forEach((row) => {
              progressMap[String(row.story_id)] = {
                chapterId: row.chapter_id ? String(row.chapter_id) : null,
                lastReadAt: row.last_read_at || row.updated_at,
              };
            });
            setReadingProgress(progressMap);

            if (typeof window !== 'undefined') {
              localStorage.setItem('rootshelf_progress_data', JSON.stringify(progressMap));
            }
          }
        } else {
          // Modo Invitado: limpiar datos privados
          setFavorites([]);
          setReadingProgress({});
          setUserUsage({
            stories: 0,
            characters: 0,
            places: 0,
            objects: 0,
            notes: 0,
            folders: 0,
          });

          if (typeof window !== 'undefined') {
            localStorage.setItem('rootshelf_favorites_data', JSON.stringify([]));
            localStorage.setItem('rootshelf_progress_data', JSON.stringify({}));
          }
        }

        await subscriptionPromise;
      } catch (err) {
        console.error('Error refreshing data from Supabase:', err);
      } finally {
        if (dataReqSeq === dataRequestSeqRef.current) {
          setDbLoading(false);
        }
      }
    },
    [refreshSubscription]
  );

  // Helper para refrescar los conteos exactos de recursos propios + ejemplos dummy sin duplicar
  const refreshUsageCounts = useCallback(async (activeUserId) => {
    if (!isSupabaseConfigured() || !supabase || !activeUserId || !isUUID(activeUserId)) {
      return;
    }
    try {
      const workspaceAuthorIds = Array.from(new Set([activeUserId, DUMMY_AUTHOR_ID]));
      const [stCount, chRows, plRows, obRows] = await Promise.all([
        supabase
          .from('stories')
          .select('*', { count: 'exact', head: true })
          .eq('author_id', activeUserId),
        supabase
          .from('characters')
          .select('id')
          .in('author_id', workspaceAuthorIds),
        supabase
          .from('places')
          .select('id')
          .in('author_id', workspaceAuthorIds),
        supabase
          .from('objects')
          .select('id')
          .in('author_id', workspaceAuthorIds),
      ]);

      if (activeUserIdRef.current !== activeUserId) return;

      setUserUsage((prev) => ({
        stories: !stCount.error && typeof stCount.count === 'number' ? stCount.count : prev.stories,
        characters: !chRows.error ? countUniqueDbIds(chRows.data) : prev.characters,
        places: !plRows.error ? countUniqueDbIds(plRows.data) : prev.places,
        objects: !obRows.error ? countUniqueDbIds(obRows.data) : prev.objects,
        notes: prev.notes,
        folders: prev.folders,
      }));
    } catch (e) {
      console.warn('Notice refreshing usage counts:', e);
    }
  }, []);

  // Comprobar disponibilidad antes de crear un recurso
  const checkResourceLimit = useCallback(
    (resourceKey) => {
      if (!isAuthenticated || !currentUser?.id) {
        return {
          canCreate: false,
          currentUsage: 0,
          limit: 0,
          remaining: 0,
          isAtLimit: true,
          isNearLimit: false,
          planTier: null,
          subscriptionStatus: null,
          isPremium: false,
          isLoading: false,
          hasError: false,
          reason: 'unauthenticated',
        };
      }

      if (isLoadingSubscription && !hasLoadedSubscription) {
        return {
          canCreate: false,
          currentUsage: userUsage[resourceKey] ?? 0,
          limit: null,
          remaining: null,
          isAtLimit: false,
          isNearLimit: false,
          planTier: null,
          subscriptionStatus: null,
          isPremium: false,
          isLoading: true,
          hasError: false,
          reason: 'loading',
        };
      }

      if (subscriptionError) {
        return {
          canCreate: false,
          currentUsage: userUsage[resourceKey] ?? 0,
          limit: null,
          remaining: null,
          isAtLimit: false,
          isNearLimit: false,
          planTier: null,
          subscriptionStatus: null,
          isPremium: false,
          isLoading: false,
          hasError: true,
          reason: 'subscription_error',
        };
      }

      const rawLimit = planLimits?.[resourceKey];
      const hasLimit = typeof rawLimit === 'number';
      const limit = hasLimit ? rawLimit : null;
      const currentUsage = userUsage[resourceKey] ?? 0;
      const isAtLimit = hasLimit ? currentUsage >= limit : false;
      const isNearLimit = hasLimit && limit > 0 ? currentUsage >= Math.max(1, limit - 1) : false;
      const remaining = hasLimit ? Math.max(0, limit - currentUsage) : null;

      return {
        canCreate: hasLimit ? !isAtLimit : false,
        currentUsage,
        limit,
        remaining,
        isAtLimit,
        isNearLimit,
        planTier,
        subscriptionStatus,
        isPremium,
        isLoading: false,
        hasError: Boolean(limitsError),
        reason: !hasLimit ? 'limits_unavailable' : isAtLimit ? 'limit_reached' : 'ok',
      };
    },
    [
      isAuthenticated,
      currentUser,
      isLoadingSubscription,
      hasLoadedSubscription,
      subscriptionError,
      limitsError,
      planLimits,
      userUsage,
      planTier,
      subscriptionStatus,
      isPremium,
    ]
  );

  // Reintento manual de carga de suscripción
  const retrySubscription = useCallback(async () => {
    await refreshSubscription({
      userId: currentUser?.id || null,
      forceLoading: true,
    });
  }, [currentUser?.id, refreshSubscription]);

  // 2. Supabase Auth Session
  useEffect(() => {
    if (!isSupabaseConfigured() || !supabase) return;

    let isSubscribed = true;
    let initialSyncStarted = false;

    async function handleUserSession(user) {
      if (!user || !isSubscribed) return;

      const userChanged = activeUserIdRef.current !== user.id;
      if (userChanged) {
        activeUserIdRef.current = user.id;
        ensuredProfileUserIdRef.current = null;
        setProfileError(null);
        setSubscription(null);
        setHasLoadedSubscription(false);
        setSubscriptionError(null);
        setIsLoadingSubscription(true);
      }

      try {
        const { profile: dbProfile, error: profErr } = await ensureUserProfile(user);

        if (!isSubscribed || activeUserIdRef.current !== user.id) return;

        if (profErr) {
          setProfileError(profErr);
        }

        const formatted = formatProfile(dbProfile, user);
        if (formatted && isSubscribed && activeUserIdRef.current === user.id) {
          setCurrentUser(formatted);
          setIsAuthenticated(true);

          if (typeof window !== 'undefined') {
            localStorage.setItem('rootshelf_session_active', 'true');
            localStorage.setItem('rootshelf_user_id', formatted.id);
            localStorage.setItem('rootshelf_username', formatted.username);
            localStorage.setItem('rootshelf_useremail', formatted.email);
            localStorage.setItem('rootshelf_userbio', formatted.bio);
            localStorage.setItem('rootshelf_userstatus', formatted.status);
            localStorage.setItem('rootshelf_useravatar', formatted.avatar || '');
          }

          loadUserLocalWorkspace(user.id);

          // Refresh all data from Supabase as primary source
          await refreshFromSupabase(user.id);
        }
      } catch (err) {
        console.warn('Notice handling user session with Supabase:', err);
      }
    }

    // Check active session on mount
    supabase.auth.getSession().then(({ data: { session } }) => {
      if (!isSubscribed) return;
      if (session?.user) {
        if (!initialSyncStarted || activeUserIdRef.current !== session.user.id) {
          initialSyncStarted = true;
          handleUserSession(session.user);
        }
      } else if (!initialSyncStarted) {
        initialSyncStarted = true;
        activeUserIdRef.current = null;
        ensuredProfileUserIdRef.current = null;
        setProfileError(null);
        setIsLoadingSubscription(false);
        resetUserLocalWorkspace();
        refreshFromSupabase(null);
      }
    });

    // Listen to Auth State Changes
    const {
      data: { subscription: authListener },
    } = supabase.auth.onAuthStateChange(async (event, session) => {
      if (!isSubscribed) return;

      if (session?.user) {
        // Evitar doble disparo inicial si getSession() ya lo inició para el mismo usuario
        if (
          event === 'INITIAL_SESSION' &&
          initialSyncStarted &&
          activeUserIdRef.current === session.user.id
        ) {
          return;
        }
        initialSyncStarted = true;
        handleUserSession(session.user);
      } else if (event === 'SIGNED_OUT') {
        initialSyncStarted = true;
        activeUserIdRef.current = null;
        ensuredProfileUserIdRef.current = null;
        subRequestSeqRef.current++;
        dataRequestSeqRef.current++;
        setIsAuthenticated(false);
        setCurrentUser(null);
        setProfileError(null);
        setSubscription(null);
        setHasLoadedSubscription(false);
        setSubscriptionError(null);
        setIsLoadingSubscription(false);
        setIsRefreshingSubscription(false);
        setFavorites([]);
        setReadingProgress({});
        pendingFavoritesRef.current.clear();
        setPendingFavoriteIds([]);
        resetUserLocalWorkspace();
        if (typeof window !== 'undefined') {
          localStorage.setItem('rootshelf_session_active', 'false');
          localStorage.removeItem('rootshelf_user_id');
          localStorage.removeItem('rootshelf_username');
          localStorage.removeItem('rootshelf_useremail');
          localStorage.removeItem('rootshelf_userbio');
          localStorage.removeItem('rootshelf_userstatus');
          localStorage.removeItem('rootshelf_useravatar');
          localStorage.removeItem('rootshelf_stories_data');
          localStorage.removeItem('rootshelf_characters_data');
          localStorage.removeItem('rootshelf_places_data');
          localStorage.removeItem('rootshelf_objects_data');
          localStorage.removeItem('rootshelf_favorites_data');
          localStorage.removeItem('rootshelf_progress_data');
        }
        refreshFromSupabase(null);
      }
    });

    return () => {
      isSubscribed = false;
      authListener?.unsubscribe();
    };
  }, [refreshFromSupabase, ensureUserProfile, loadUserLocalWorkspace, resetUserLocalWorkspace]);

  // 3. Revalidación automática de suscripción al volver a la pestaña / enfocar ventana
  useEffect(() => {
    if (!isSupabaseConfigured() || !supabase) return;

    const handleRevalidate = () => {
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') {
        return;
      }
      const now = Date.now();
      if (now - lastAutoRefreshRef.current < 4000) return;
      lastAutoRefreshRef.current = now;

      if (isAuthenticated && isUUID(currentUser?.id)) {
        refreshSubscription({ userId: currentUser.id, silent: true });
      } else {
        refreshSubscription({ userId: null, silent: true });
      }
    };

    window.addEventListener('focus', handleRevalidate);
    window.addEventListener('online', handleRevalidate);
    document.addEventListener('visibilitychange', handleRevalidate);

    return () => {
      window.removeEventListener('focus', handleRevalidate);
      window.removeEventListener('online', handleRevalidate);
      document.removeEventListener('visibilitychange', handleRevalidate);
    };
  }, [isAuthenticated, currentUser?.id, refreshSubscription]);

  // Strict ownership helpers (separates user resources from public/catalog records)
  const isRecordOwner = useCallback(
    (record) => {
      if (!isAuthenticated || !record || !currentUser?.id) return false;
      if (isSupabaseConfigured() && isUUID(currentUser.id)) {
        return Boolean(record.authorId && String(record.authorId) === String(currentUser.id));
      }
      if (record.authorId && String(record.authorId) === String(currentUser.id)) return true;
      if (
        currentUser.username &&
        record.author &&
        currentUser.username.trim().toLowerCase() === record.author.trim().toLowerCase()
      ) {
        return true;
      }
      return false;
    },
    [isAuthenticated, currentUser]
  );

  // Reliable story owner check
  const isStoryOwner = useCallback(
    (story) => isRecordOwner(story),
    [isRecordOwner]
  );

  // Verify live Supabase session, auth.getUser(), and public.profiles row before writes
  const verifyActiveSupabaseSession = useCallback(async () => {
    if (!isSupabaseConfigured() || !supabase) {
      return { ok: false, error: 'Supabase no está configurado.' };
    }

    const [{ data: sessionData, error: sessionErr }, { data: authData, error: userErr }] =
      await Promise.all([supabase.auth.getSession(), supabase.auth.getUser()]);

    if (sessionErr || userErr || !sessionData?.session?.access_token || !authData?.user?.id) {
      return {
        ok: false,
        error: 'Tu sesión no es válida o expiró. Volvé a iniciar sesión.',
      };
    }

    if (currentUser?.id && String(authData.user.id) !== String(currentUser.id)) {
      return {
        ok: false,
        error: 'La sesión activa no coincide con el usuario actual. Recargá la página e intentá de nuevo.',
      };
    }

    if (ensuredProfileUserIdRef.current !== authData.user.id) {
      const { error: profErr } = await ensureUserProfile(authData.user);
      if (profErr) {
        return {
          ok: false,
          error: `Tu perfil en la base de datos no está listo: ${profErr}`,
        };
      }
    }

    return {
      ok: true,
      accessToken: sessionData.session.access_token,
      verifiedUserId: authData.user.id,
    };
  }, [currentUser?.id, ensureUserProfile]);

  const callResourcesApi = useCallback(async (method, payload, accessToken) => {
    const res = await fetch('/api/resources', {
      method,
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${accessToken}`,
      },
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => ({}));
    return { status: res.status, ok: res.ok, data };
  }, []);

  // Unified workspace resource check: user's own records + shared dummy examples (never other real users)
  const isWorkspaceResource = useCallback(
    (record) => isRecordOwner(record) || isDummyRecord(record),
    [isRecordOwner]
  );

  // Strict delete permission: allows user-owned records (including user-owned dummy items), blocks shared/global dummies and other users' records
  const canDeleteRecord = useCallback(
    (record) => {
      if (!isAuthenticated || !record || !currentUser?.id) return false;
      if (isSharedDummyRecord(record, currentUser.id)) return false;
      return isRecordOwner(record);
    },
    [isAuthenticated, currentUser?.id, isRecordOwner]
  );

  // Returns stories linked to a given character, place, or object
  const getLinkedStories = useCallback(
    (resourceType, record) => {
      if (!record || !Array.isArray(stories)) return [];
      const candidateIds = new Set(
        [record.id, record.mockId].filter(Boolean).map((v) => String(v))
      );
      const recordStoryId = record.storyId ? String(record.storyId) : '';
      const appearsInTitle =
        typeof record.appearsIn === 'string' ? record.appearsIn.trim().toLowerCase() : '';

      return stories.filter((story) => {
        if (!story) return false;
        if (recordStoryId && String(story.id) === recordStoryId) return true;
        if (resourceType === 'character' && Array.isArray(story.characters)) {
          return story.characters.some((id) => candidateIds.has(String(id)));
        }
        if (resourceType === 'place') {
          if (
            Array.isArray(story.locations) &&
            story.locations.some((id) => candidateIds.has(String(id)))
          ) {
            return true;
          }
          if (
            appearsInTitle &&
            story.title &&
            story.title.trim().toLowerCase() === appearsInTitle
          ) {
            return true;
          }
        }
        if (resourceType === 'object') {
          if (
            Array.isArray(story.objects) &&
            story.objects.some((id) => candidateIds.has(String(id)))
          ) {
            return true;
          }
          if (
            appearsInTitle &&
            story.title &&
            story.title.trim().toLowerCase() === appearsInTitle
          ) {
            return true;
          }
        }
        return false;
      });
    },
    [stories]
  );

  // Unified, deduplicated collections consumed by both general tabs and story selectors
  const workspaceCharacters = useMemo(
    () => deduplicateById(characters.filter((c) => isWorkspaceResource(c))),
    [characters, isWorkspaceResource]
  );

  const workspacePlaces = useMemo(
    () => deduplicateById(places.filter((p) => isWorkspaceResource(p))),
    [places, isWorkspaceResource]
  );

  const workspaceObjects = useMemo(
    () => deduplicateById(objects.filter((o) => isWorkspaceResource(o))),
    [objects, isWorkspaceResource]
  );

  // Keep offline usage counts synchronized when running without Supabase
  useEffect(() => {
    if (isSupabaseConfigured()) return;
    if (!isAuthenticated || !currentUser?.id) return;

    setUserUsage((prev) => ({
      ...prev,
      stories: stories.filter((s) => String(s.authorId) === String(currentUser.id)).length,
      characters: countWorkspaceItems(characters, currentUser.id),
      places: countWorkspaceItems(places, currentUser.id),
      objects: countWorkspaceItems(objects, currentUser.id),
    }));
  }, [isAuthenticated, currentUser?.id, stories, characters, places, objects]);

  // PRIMARY SUPABASE WRITES: Stories
  const saveStories = useCallback(
    async (newStories) => {
      const isSupabaseActive = isSupabaseConfigured() && supabase && isAuthenticated && isUUID(currentUser?.id);
      const isCreatingNew = newStories.some((s) => !isUUID(s.id));

      if (isCreatingNew) {
        const check = checkResourceLimit('stories');
        if (!check.canCreate) {
          if (check.reason === 'limit_reached') {
            openPlanLimitModal('stories');
            return {
              success: false,
              limitReached: true,
              error: `Alcanzaste el límite de ${check.limit} historias de tu plan.`,
            };
          }
          return {
            success: false,
            limitReached: false,
            error: check.isLoading
              ? 'Verificando el estado de tu plan. Intentá de nuevo en un instante.'
              : 'No pudimos verificar los límites de tu plan.',
          };
        }
      }

      const previousStories = stories;

      if (isSupabaseActive) {
        if (ensuredProfileUserIdRef.current !== currentUser.id) {
          const { data: authData } = await supabase.auth.getUser();
          if (authData?.user) {
            const { error: profErr } = await ensureUserProfile(authData.user);
            if (profErr) {
              return {
                success: false,
                error: `Tu perfil en la base de datos no está listo: ${profErr}`,
              };
            }
          }
        }

        const prevById = new Map(previousStories.map((item) => [String(item.id), item]));
        const resolvedStories = [];
        let createdId = null;
        let createdCount = 0;

        try {
          for (const rawStory of newStories) {
            const s = { ...rawStory };
            const isNew = !isUUID(s.id);
            const belongsToCurrentUser = Boolean(
              s.authorId && String(s.authorId) === String(currentUser.id)
            );

            // Never mutate or overwrite records belonging to other authors
            if (!isNew && !belongsToCurrentUser) {
              resolvedStories.push(rawStory);
              continue;
            }

            if (isNew) {
              const dbStory = toDbStory(s, currentUser.id);
              delete dbStory.id;

              const { data: createdStory, error: insertErr } = await supabase
                .from('stories')
                .insert(dbStory)
                .select()
                .single();

              if (insertErr || !createdStory?.id) {
                const isLimitError =
                  insertErr?.code === 'P0001' ||
                  insertErr?.message?.toLowerCase().includes('límite') ||
                  insertErr?.message?.toLowerCase().includes('limit');

                if (isLimitError) {
                  openPlanLimitModal('stories');
                  await refreshUsageCounts(currentUser.id);
                  return {
                    success: false,
                    limitReached: true,
                    error: 'Límite de historias alcanzado en la base de datos.',
                  };
                }
                return {
                  success: false,
                  error: insertErr?.message || 'No se pudo guardar la historia en Supabase.',
                };
              }

              const createdChapters = [];
              if (Array.isArray(s.chapters) && s.chapters.length > 0) {
                for (let i = 0; i < s.chapters.length; i++) {
                  const ch = s.chapters[i];
                  const dbChapter = toDbChapter(ch, createdStory.id, i);
                  delete dbChapter.id;
                  const { data: createdCh, error: chErr } = await supabase
                    .from('chapters')
                    .insert(dbChapter)
                    .select()
                    .single();
                  if (chErr) {
                    return {
                      success: false,
                      error: chErr.message || 'Se creó la historia, pero falló al guardar los capítulos.',
                    };
                  }
                  if (createdCh) createdChapters.push(createdCh);
                }
              }

              const formattedCreated = formatStory(createdStory, createdChapters, {
                username: currentUser.username,
              });
              createdId = formattedCreated.id;
              createdCount++;
              resolvedStories.push(formattedCreated);
            } else {
              const prevStory = prevById.get(String(s.id));
              if (prevStory && JSON.stringify(prevStory) === JSON.stringify(s)) {
                resolvedStories.push(prevStory);
                continue;
              }

              const dbStory = toDbStory(s, currentUser.id);
              delete dbStory.id;

              const { data: updatedStory, error: updateErr } = await supabase
                .from('stories')
                .update(dbStory)
                .eq('id', s.id)
                .eq('author_id', currentUser.id)
                .select()
                .single();

              if (updateErr || !updatedStory) {
                return {
                  success: false,
                  error: updateErr?.message || 'No se pudo actualizar la historia en Supabase.',
                };
              }

              const resolvedChapters = [];
              const incomingChapters = Array.isArray(s.chapters) ? s.chapters : [];
              const prevChapters = Array.isArray(prevStory?.chapters) ? prevStory.chapters : [];
              const prevChById = new Map(prevChapters.map((c) => [String(c.id), c]));
              const incomingChIds = new Set(incomingChapters.map((c) => String(c.id)));

              const removedChapterIds = prevChapters
                .filter((c) => isUUID(c.id) && !incomingChIds.has(String(c.id)))
                .map((c) => c.id);

              if (removedChapterIds.length > 0) {
                const { error: delChErr } = await supabase
                  .from('chapters')
                  .delete()
                  .eq('story_id', s.id)
                  .in('id', removedChapterIds);
                if (delChErr) {
                  return {
                    success: false,
                    error: delChErr.message || 'No se pudieron eliminar capítulos quitados.',
                  };
                }
              }

              for (let i = 0; i < incomingChapters.length; i++) {
                const ch = incomingChapters[i];
                const dbChapter = toDbChapter(ch, s.id, i);

                if (isUUID(ch.id)) {
                  const prevCh = prevChById.get(String(ch.id));
                  if (prevCh && JSON.stringify(prevCh) === JSON.stringify(ch)) {
                    resolvedChapters.push(prevCh);
                    continue;
                  }
                  delete dbChapter.id;
                  const { data: updatedCh, error: chUpdateErr } = await supabase
                    .from('chapters')
                    .update(dbChapter)
                    .eq('id', ch.id)
                    .eq('story_id', s.id)
                    .select()
                    .single();
                  if (chUpdateErr) {
                    return {
                      success: false,
                      error: chUpdateErr.message || 'Error al actualizar capítulo en Supabase.',
                    };
                  }
                  resolvedChapters.push(updatedCh || ch);
                } else {
                  delete dbChapter.id;
                  const { data: createdCh, error: chInsertErr } = await supabase
                    .from('chapters')
                    .insert(dbChapter)
                    .select()
                    .single();
                  if (chInsertErr) {
                    return {
                      success: false,
                      error: chInsertErr.message || 'Error al guardar nuevo capítulo en Supabase.',
                    };
                  }
                  if (createdCh) resolvedChapters.push(createdCh);
                }
              }

              const formattedUpdated = formatStory(updatedStory, resolvedChapters, {
                username: currentUser.username,
              });
              resolvedStories.push(formattedUpdated);
            }
          }

          setStories(resolvedStories);
          if (typeof window !== 'undefined') {
            try {
              localStorage.setItem('rootshelf_stories_data', JSON.stringify(resolvedStories));
            } catch (e) {}
          }
          if (createdCount > 0) {
            setUserUsage((prev) => ({
              ...prev,
              stories: (prev.stories || 0) + createdCount,
            }));
          }
          await refreshUsageCounts(currentUser.id);
          return { success: true, createdId, items: resolvedStories };
        } catch (err) {
          console.warn('Error saving story to Supabase:', err);
          return { success: false, error: err?.message || 'Error inesperado al guardar historia.' };
        }
      }

      // Offline / LocalStorage fallback
      let offlineCreatedId = null;
      const normalizedOffline = newStories.map((s) => {
        if (!s.authorId && currentUser?.id) {
          if (!offlineCreatedId) offlineCreatedId = s.id;
          return { ...s, authorId: currentUser.id };
        }
        return s;
      });
      setStories(normalizedOffline);
      if (typeof window !== 'undefined') {
        try {
          localStorage.setItem('rootshelf_stories_data', JSON.stringify(normalizedOffline));
        } catch (e) {}
      }
      if (currentUser?.id) {
        const ownedCount = normalizedOffline.filter(
          (s) => String(s.authorId) === String(currentUser.id)
        ).length;
        setUserUsage((prev) => ({ ...prev, stories: ownedCount }));
      }
      return { success: true, createdId: offlineCreatedId, items: normalizedOffline };
    },
    [
      stories,
      isAuthenticated,
      currentUser,
      checkResourceLimit,
      openPlanLimitModal,
      refreshUsageCounts,
      ensureUserProfile,
    ]
  );

  // DELETE Story
  const deleteStory = useCallback(
    async (storyId) => {
      const target = stories.find((s) => String(s.id) === String(storyId));
      if (!target) {
        return { success: false, error: 'No se encontró la historia a eliminar.' };
      }
      if (!canDeleteRecord(target)) {
        return { success: false, error: 'No tenés permiso para eliminar esta historia.' };
      }

      const isSupabaseActive = isSupabaseConfigured() && supabase && isAuthenticated && isUUID(currentUser?.id);

      if (isSupabaseActive && isUUID(storyId)) {
        try {
          const sessionCheck = await verifyActiveSupabaseSession();
          if (!sessionCheck.ok) {
            return { success: false, error: sessionCheck.error };
          }
          const { verifiedUserId, accessToken } = sessionCheck;

          // 1. Detach story_id from user's characters, places & objects so linked worldbuilding items are preserved without invalid FKs
          const detachTypes = ['characters', 'places', 'objects'];
          for (const resourceType of detachTypes) {
            const apiRes = await callResourcesApi(
              'PATCH',
              { resourceType, action: 'detach_story', storyId },
              accessToken
            );
            if (apiRes.status === 503) {
              const { error: fallbackErr } = await supabase
                .from(resourceType)
                .update({ story_id: null })
                .eq('story_id', storyId)
                .eq('author_id', verifiedUserId);
              if (fallbackErr) {
                return {
                  success: false,
                  error:
                    fallbackErr.message ||
                    'No se pudieron desvincular los recursos asociados a la historia.',
                };
              }
            } else if (!apiRes.ok) {
              return {
                success: false,
                error:
                  apiRes.data?.error ||
                  'No se pudieron desvincular los recursos asociados a la historia.',
              };
            }
          }

          // 2. Clean up user's favorites & reading progress referencing this story (best-effort)
          await Promise.all([
            supabase
              .from('favorites')
              .delete()
              .eq('story_id', storyId)
              .eq('user_id', currentUser.id),
            supabase
              .from('reading_progress')
              .delete()
              .eq('story_id', storyId)
              .eq('user_id', currentUser.id),
          ]);

          // 3. Delete chapters belonging to this story
          const { error: chErr } = await supabase
            .from('chapters')
            .delete()
            .eq('story_id', storyId);

          if (chErr) {
            return {
              success: false,
              error: chErr.message || 'No se pudieron eliminar los capítulos de la historia.',
            };
          }

          // 4. Delete the story itself and verify deletion occurred
          const { data: deletedRows, error: storyErr } = await supabase
            .from('stories')
            .delete()
            .eq('id', storyId)
            .eq('author_id', currentUser.id)
            .select('id');

          if (storyErr) {
            return {
              success: false,
              error: storyErr.message || 'No se pudo eliminar la historia en Supabase.',
            };
          }

          if (!deletedRows || deletedRows.length === 0) {
            return {
              success: false,
              error: 'No se pudo confirmar la eliminación de la historia en Supabase.',
            };
          }
        } catch (err) {
          console.warn('Error deleting story in Supabase:', err);
          return { success: false, error: err?.message || 'Error al eliminar la historia.' };
        }
      }

      const updatedStories = stories.filter((s) => String(s.id) !== String(storyId));
      const updatedChars = characters.map((c) =>
        String(c.storyId) === String(storyId) ? { ...c, storyId: '' } : c
      );
      const updatedPlaces = places.map((p) =>
        String(p.storyId) === String(storyId) ? { ...p, storyId: '' } : p
      );
      const updatedObjects = objects.map((o) =>
        String(o.storyId) === String(storyId) ? { ...o, storyId: '' } : o
      );
      const updatedFavorites = favorites.filter((id) => String(id) !== String(storyId));
      const updatedProgress = { ...readingProgress };
      delete updatedProgress[String(storyId)];

      setStories(updatedStories);
      setCharacters(updatedChars);
      setPlaces(updatedPlaces);
      setObjects(updatedObjects);
      setFavorites(updatedFavorites);
      setReadingProgress(updatedProgress);

      if (typeof window !== 'undefined') {
        try {
          localStorage.setItem('rootshelf_stories_data', JSON.stringify(updatedStories));
          localStorage.setItem('rootshelf_characters_data', JSON.stringify(updatedChars));
          localStorage.setItem('rootshelf_places_data', JSON.stringify(updatedPlaces));
          localStorage.setItem('rootshelf_objects_data', JSON.stringify(updatedObjects));
          localStorage.setItem('rootshelf_favorites_data', JSON.stringify(updatedFavorites));
          localStorage.setItem('rootshelf_progress_data', JSON.stringify(updatedProgress));
        } catch (e) {}
      }

      if (isSupabaseActive) {
        setUserUsage((prev) => ({
          ...prev,
          stories: Math.max(0, (prev.stories || 0) - 1),
        }));
        await refreshUsageCounts(currentUser.id);
      } else if (currentUser?.id) {
        const ownedCount = updatedStories.filter(
          (s) => String(s.authorId) === String(currentUser.id)
        ).length;
        setUserUsage((prev) => ({ ...prev, stories: ownedCount }));
      }

      return { success: true };
    },
    [
      stories,
      characters,
      places,
      objects,
      favorites,
      readingProgress,
      isAuthenticated,
      currentUser,
      canDeleteRecord,
      refreshUsageCounts,
      verifyActiveSupabaseSession,
      callResourcesApi,
    ]
  );

  // PRIMARY SUPABASE WRITES: Characters
  const saveCharacters = useCallback(
    async (newChars) => {
      const isSupabaseActive = isSupabaseConfigured() && supabase && isAuthenticated && isUUID(currentUser?.id);
      const prevIds = new Set(characters.map((c) => String(c.id)));
      const isCreatingNew = newChars.some(
        (c) => (!isUUID(c.id) && !isDummyRecord(c)) || (!prevIds.has(String(c.id)) && !isDummyRecord(c))
      );

      if (isCreatingNew) {
        const check = checkResourceLimit('characters');
        if (!check.canCreate) {
          if (check.reason === 'limit_reached') {
            openPlanLimitModal('characters');
            return {
              success: false,
              limitReached: true,
              error: `Alcanzaste el límite de ${check.limit} personajes de tu plan.`,
            };
          }
          return {
            success: false,
            limitReached: false,
            error: check.isLoading
              ? 'Verificando el estado de tu plan. Intentá de nuevo en un instante.'
              : 'No pudimos verificar los límites de tu plan.',
          };
        }
      }

      const previousChars = characters;

      if (isSupabaseActive) {
        const sessionCheck = await verifyActiveSupabaseSession();
        if (!sessionCheck.ok) {
          return { success: false, error: sessionCheck.error };
        }
        const { verifiedUserId, accessToken } = sessionCheck;

        const prevById = new Map(previousChars.map((item) => [String(item.id), item]));
        const resolvedChars = [];
        let createdId = null;

        try {
          for (const rawChar of newChars) {
            const c = { ...rawChar };
            const isNew = !isUUID(c.id) && !isDummyRecord(c);
            const belongsToCurrentUser = Boolean(
              c.authorId && String(c.authorId) === String(verifiedUserId)
            );

            // Never mutate or overwrite shared dummy examples or other authors' rows
            if (!isNew && (!belongsToCurrentUser || isSharedDummyRecord(c, verifiedUserId))) {
              resolvedChars.push(rawChar);
              continue;
            }

            if (isNew) {
              const apiRes = await callResourcesApi(
                'POST',
                { resourceType: 'characters', item: { ...c, authorId: verifiedUserId } },
                accessToken
              );

              if (apiRes.status !== 503) {
                if (!apiRes.ok || !apiRes.data?.item?.id) {
                  if (apiRes.data?.limitReached) {
                    openPlanLimitModal('characters');
                    await refreshUsageCounts(verifiedUserId);
                    return {
                      success: false,
                      limitReached: true,
                      error: apiRes.data?.error || 'Límite de personajes alcanzado.',
                    };
                  }
                  return {
                    success: false,
                    error: apiRes.data?.error || 'No se pudo guardar el personaje en Supabase.',
                  };
                }

                createdId = apiRes.data.item.id;
                resolvedChars.push(apiRes.data.item);
              } else {
                const dbChar = toDbCharacter(c, verifiedUserId);
                delete dbChar.id;

                const { data: created, error: insertErr } = await supabase
                  .from('characters')
                  .insert(dbChar)
                  .select()
                  .single();

                if (insertErr || !created?.id) {
                  const isLimitError =
                    insertErr?.code === 'P0001' ||
                    insertErr?.message?.toLowerCase().includes('límite') ||
                    insertErr?.message?.toLowerCase().includes('limit');

                  if (isLimitError) {
                    openPlanLimitModal('characters');
                    await refreshUsageCounts(verifiedUserId);
                    return {
                      success: false,
                      limitReached: true,
                      error: 'Límite de personajes alcanzado en la base de datos.',
                    };
                  }
                  return {
                    success: false,
                    error: insertErr?.message || 'No se pudo guardar el personaje en Supabase.',
                  };
                }

                const formattedCreated = formatCharacter(created);
                createdId = formattedCreated.id;
                resolvedChars.push(formattedCreated);
              }
            } else {
              const prevChar = prevById.get(String(c.id));
              if (prevChar && JSON.stringify(prevChar) === JSON.stringify(c)) {
                resolvedChars.push(prevChar);
                continue;
              }

              const apiRes = await callResourcesApi(
                'PATCH',
                { resourceType: 'characters', item: { ...c, authorId: verifiedUserId } },
                accessToken
              );

              if (apiRes.status !== 503) {
                if (!apiRes.ok || !apiRes.data?.item?.id) {
                  return {
                    success: false,
                    error: apiRes.data?.error || 'No se pudo actualizar el personaje en Supabase.',
                  };
                }
                resolvedChars.push(apiRes.data.item);
              } else {
                const dbChar = toDbCharacter(c, verifiedUserId);
                delete dbChar.id;
                if (!isUUID(c.storyId)) {
                  dbChar.story_id = null;
                }

                const { data: updated, error: updateErr } = await supabase
                  .from('characters')
                  .update(dbChar)
                  .eq('id', c.id)
                  .eq('author_id', verifiedUserId)
                  .select()
                  .single();

                if (updateErr || !updated) {
                  return {
                    success: false,
                    error: updateErr?.message || 'No se pudo actualizar el personaje en Supabase.',
                  };
                }

                resolvedChars.push(formatCharacter(updated));
              }
            }
          }

          const finalChars = filterWorkspaceItems(resolvedChars, verifiedUserId);
          setCharacters(finalChars);
          if (typeof window !== 'undefined') {
            try {
              localStorage.setItem('rootshelf_characters_data', JSON.stringify(finalChars));
            } catch (e) {}
          }
          setUserUsage((prev) => ({
            ...prev,
            characters: countWorkspaceItems(finalChars, verifiedUserId),
          }));
          await refreshUsageCounts(verifiedUserId);
          return { success: true, createdId, items: finalChars };
        } catch (err) {
          console.warn('Error saving character to Supabase:', err);
          return { success: false, error: err?.message || 'Error inesperado al guardar personaje.' };
        }
      }

      let offlineCreatedId = null;
      const normalizedOffline = deduplicateById(
        newChars.map((c) => {
          if (!c.authorId && currentUser?.id && !isDummyRecord(c)) {
            if (!offlineCreatedId) offlineCreatedId = c.id;
            return { ...c, authorId: currentUser.id };
          }
          return c;
        })
      );
      setCharacters(normalizedOffline);
      if (typeof window !== 'undefined') {
        try {
          localStorage.setItem('rootshelf_characters_data', JSON.stringify(normalizedOffline));
        } catch (e) {}
      }
      if (currentUser?.id) {
        setUserUsage((prev) => ({
          ...prev,
          characters: countWorkspaceItems(normalizedOffline, currentUser.id),
        }));
      }
      return { success: true, createdId: offlineCreatedId, items: normalizedOffline };
    },
    [
      characters,
      isAuthenticated,
      currentUser,
      checkResourceLimit,
      openPlanLimitModal,
      refreshUsageCounts,
      verifyActiveSupabaseSession,
      callResourcesApi,
    ]
  );

  // DELETE Character
  const deleteCharacter = useCallback(
    async (charId) => {
      const target = characters.find((c) => String(c.id) === String(charId));
      if (!target) {
        return { success: false, error: 'No se encontró el personaje a eliminar.' };
      }
      if (!canDeleteRecord(target)) {
        return { success: false, error: 'No tenés permiso para eliminar este personaje.' };
      }

      const idsToUnlink = new Set(
        [String(charId), ...(target.mockId ? [String(target.mockId)] : [])]
      );
      const isSupabaseActive = isSupabaseConfigured() && supabase && isAuthenticated && isUUID(currentUser?.id);

      const affectedOwnedStories = stories.filter(
        (s) =>
          isRecordOwner(s) &&
          Array.isArray(s.characters) &&
          s.characters.some((id) => idsToUnlink.has(String(id)))
      );

      if (isSupabaseActive && isUUID(charId)) {
        try {
          const sessionCheck = await verifyActiveSupabaseSession();
          if (!sessionCheck.ok) {
            return { success: false, error: sessionCheck.error };
          }
          const { verifiedUserId, accessToken } = sessionCheck;

          const apiRes = await callResourcesApi(
            'DELETE',
            { resourceType: 'characters', id: charId },
            accessToken
          );

          if (apiRes.status === 503) {
            const { data: deletedRows, error: delErr } = await supabase
              .from('characters')
              .delete()
              .eq('id', charId)
              .eq('author_id', verifiedUserId)
              .select('id');

            if (delErr) {
              return {
                success: false,
                error: delErr.message || 'No se pudo eliminar el personaje en Supabase.',
              };
            }

            if (!deletedRows || deletedRows.length === 0) {
              return {
                success: false,
                error: 'No se pudo confirmar la eliminación del personaje en Supabase.',
              };
            }
          } else if (!apiRes.ok) {
            return {
              success: false,
              error: apiRes.data?.error || 'No se pudo eliminar el personaje en Supabase.',
            };
          }

          // Clean up character references inside user's stories tags without deleting stories or chapters
          for (const story of affectedOwnedStories) {
            if (!isUUID(story.id)) continue;
            const nextStory = {
              ...story,
              characters: story.characters.filter((id) => !idsToUnlink.has(String(id))),
            };
            const dbStory = toDbStory(nextStory, verifiedUserId);
            const { error: storyUpdateErr } = await supabase
              .from('stories')
              .update({
                tags: dbStory.tags,
                updated_at: dbStory.updated_at,
              })
              .eq('id', story.id)
              .eq('author_id', verifiedUserId);

            if (storyUpdateErr) {
              console.warn('Notice unlinking character from story in Supabase:', storyUpdateErr);
            }
          }
        } catch (err) {
          console.warn('Error deleting character in Supabase:', err);
          return { success: false, error: err?.message || 'Error al eliminar el personaje.' };
        }
      }

      const updated = characters.filter((c) => String(c.id) !== String(charId));
      const updatedStories = stories.map((s) =>
        Array.isArray(s.characters) && s.characters.some((id) => idsToUnlink.has(String(id)))
          ? {
              ...s,
              characters: s.characters.filter((id) => !idsToUnlink.has(String(id))),
            }
          : s
      );

      setCharacters(updated);
      setStories(updatedStories);
      if (typeof window !== 'undefined') {
        try {
          localStorage.setItem('rootshelf_characters_data', JSON.stringify(updated));
          localStorage.setItem('rootshelf_stories_data', JSON.stringify(updatedStories));
        } catch (e) {}
      }

      if (isSupabaseActive) {
        setUserUsage((prev) => ({
          ...prev,
          characters: countWorkspaceItems(updated, currentUser.id),
        }));
        await refreshUsageCounts(currentUser.id);
      } else if (currentUser?.id) {
        setUserUsage((prev) => ({
          ...prev,
          characters: countWorkspaceItems(updated, currentUser.id),
        }));
      }

      return { success: true };
    },
    [
      characters,
      stories,
      isAuthenticated,
      currentUser,
      isRecordOwner,
      canDeleteRecord,
      refreshUsageCounts,
      verifyActiveSupabaseSession,
      callResourcesApi,
    ]
  );

  // PRIMARY SUPABASE WRITES: Places
  const savePlaces = useCallback(
    async (newPlaces) => {
      const isSupabaseActive = isSupabaseConfigured() && supabase && isAuthenticated && isUUID(currentUser?.id);
      const prevIds = new Set(places.map((p) => String(p.id)));
      const isCreatingNew = newPlaces.some(
        (p) => (!isUUID(p.id) && !isDummyRecord(p)) || (!prevIds.has(String(p.id)) && !isDummyRecord(p))
      );

      if (isCreatingNew) {
        const check = checkResourceLimit('places');
        if (!check.canCreate) {
          if (check.reason === 'limit_reached') {
            openPlanLimitModal('places');
            return {
              success: false,
              limitReached: true,
              error: `Alcanzaste el límite de ${check.limit} lugares de tu plan.`,
            };
          }
          return {
            success: false,
            limitReached: false,
            error: check.isLoading
              ? 'Verificando el estado de tu plan. Intentá de nuevo en un instante.'
              : 'No pudimos verificar los límites de tu plan.',
          };
        }
      }

      const previousPlaces = places;

      if (isSupabaseActive) {
        const sessionCheck = await verifyActiveSupabaseSession();
        if (!sessionCheck.ok) {
          return { success: false, error: sessionCheck.error };
        }
        const { verifiedUserId, accessToken } = sessionCheck;

        const prevById = new Map(previousPlaces.map((item) => [String(item.id), item]));
        const resolvedPlaces = [];
        let createdId = null;

        try {
          for (const rawPlace of newPlaces) {
            const p = { ...rawPlace };
            const isNew = !isUUID(p.id) && !isDummyRecord(p);
            const belongsToCurrentUser = Boolean(
              p.authorId && String(p.authorId) === String(verifiedUserId)
            );

            // Never mutate or overwrite shared dummy examples or other authors' rows
            if (!isNew && (!belongsToCurrentUser || isSharedDummyRecord(p, verifiedUserId))) {
              resolvedPlaces.push(rawPlace);
              continue;
            }

            if (isNew) {
              const apiRes = await callResourcesApi(
                'POST',
                { resourceType: 'places', item: { ...p, authorId: verifiedUserId } },
                accessToken
              );

              if (apiRes.status !== 503) {
                if (!apiRes.ok || !apiRes.data?.item?.id) {
                  if (apiRes.data?.limitReached) {
                    openPlanLimitModal('places');
                    await refreshUsageCounts(verifiedUserId);
                    return {
                      success: false,
                      limitReached: true,
                      error: apiRes.data?.error || 'Límite de lugares alcanzado.',
                    };
                  }
                  return {
                    success: false,
                    error: apiRes.data?.error || 'No se pudo guardar el lugar en Supabase.',
                  };
                }

                createdId = apiRes.data.item.id;
                resolvedPlaces.push(apiRes.data.item);
              } else {
                const dbPlace = toDbPlace(p, verifiedUserId);
                delete dbPlace.id;

                const { data: created, error: insertErr } = await supabase
                  .from('places')
                  .insert(dbPlace)
                  .select()
                  .single();

                if (insertErr || !created?.id) {
                  const isLimitError =
                    insertErr?.code === 'P0001' ||
                    insertErr?.message?.toLowerCase().includes('límite') ||
                    insertErr?.message?.toLowerCase().includes('limit');

                  if (isLimitError) {
                    openPlanLimitModal('places');
                    await refreshUsageCounts(verifiedUserId);
                    return {
                      success: false,
                      limitReached: true,
                      error: 'Límite de lugares alcanzado en la base de datos.',
                    };
                  }
                  return {
                    success: false,
                    error: insertErr?.message || 'No se pudo guardar el lugar en Supabase.',
                  };
                }

                const formattedCreated = formatPlace(created);
                createdId = formattedCreated.id;
                resolvedPlaces.push(formattedCreated);
              }
            } else {
              const prevPlace = prevById.get(String(p.id));
              if (prevPlace && JSON.stringify(prevPlace) === JSON.stringify(p)) {
                resolvedPlaces.push(prevPlace);
                continue;
              }

              const apiRes = await callResourcesApi(
                'PATCH',
                { resourceType: 'places', item: { ...p, authorId: verifiedUserId } },
                accessToken
              );

              if (apiRes.status !== 503) {
                if (!apiRes.ok || !apiRes.data?.item?.id) {
                  return {
                    success: false,
                    error: apiRes.data?.error || 'No se pudo actualizar el lugar en Supabase.',
                  };
                }
                resolvedPlaces.push(apiRes.data.item);
              } else {
                const dbPlace = toDbPlace(p, verifiedUserId);
                delete dbPlace.id;
                if (!isUUID(p.storyId)) {
                  dbPlace.story_id = null;
                }

                const { data: updated, error: updateErr } = await supabase
                  .from('places')
                  .update(dbPlace)
                  .eq('id', p.id)
                  .eq('author_id', verifiedUserId)
                  .select()
                  .single();

                if (updateErr || !updated) {
                  return {
                    success: false,
                    error: updateErr?.message || 'No se pudo actualizar el lugar en Supabase.',
                  };
                }

                resolvedPlaces.push(formatPlace(updated));
              }
            }
          }

          const finalPlaces = filterWorkspaceItems(resolvedPlaces, verifiedUserId);
          setPlaces(finalPlaces);
          if (typeof window !== 'undefined') {
            try {
              localStorage.setItem('rootshelf_places_data', JSON.stringify(finalPlaces));
            } catch (e) {}
          }
          setUserUsage((prev) => ({
            ...prev,
            places: countWorkspaceItems(finalPlaces, verifiedUserId),
          }));
          await refreshUsageCounts(verifiedUserId);
          return { success: true, createdId, items: finalPlaces };
        } catch (err) {
          console.warn('Error saving place to Supabase:', err);
          return { success: false, error: err?.message || 'Error inesperado al guardar lugar.' };
        }
      }

      let offlineCreatedId = null;
      const normalizedOffline = deduplicateById(
        newPlaces.map((p) => {
          if (!p.authorId && currentUser?.id && !isDummyRecord(p)) {
            if (!offlineCreatedId) offlineCreatedId = p.id;
            return { ...p, authorId: currentUser.id };
          }
          return p;
        })
      );
      setPlaces(normalizedOffline);
      if (typeof window !== 'undefined') {
        try {
          localStorage.setItem('rootshelf_places_data', JSON.stringify(normalizedOffline));
        } catch (e) {}
      }
      if (currentUser?.id) {
        setUserUsage((prev) => ({
          ...prev,
          places: countWorkspaceItems(normalizedOffline, currentUser.id),
        }));
      }
      return { success: true, createdId: offlineCreatedId, items: normalizedOffline };
    },
    [
      places,
      isAuthenticated,
      currentUser,
      checkResourceLimit,
      openPlanLimitModal,
      refreshUsageCounts,
      verifyActiveSupabaseSession,
      callResourcesApi,
    ]
  );

  // DELETE Place
  const deletePlace = useCallback(
    async (placeId) => {
      const target = places.find((p) => String(p.id) === String(placeId));
      if (!target) {
        return { success: false, error: 'No se encontró el lugar a eliminar.' };
      }
      if (!canDeleteRecord(target)) {
        return { success: false, error: 'No tenés permiso para eliminar este lugar.' };
      }

      const idsToUnlink = new Set(
        [String(placeId), ...(target.mockId ? [String(target.mockId)] : [])]
      );
      const isSupabaseActive = isSupabaseConfigured() && supabase && isAuthenticated && isUUID(currentUser?.id);

      const affectedOwnedStories = stories.filter(
        (s) =>
          isRecordOwner(s) &&
          Array.isArray(s.locations) &&
          s.locations.some((id) => idsToUnlink.has(String(id)))
      );

      if (isSupabaseActive && isUUID(placeId)) {
        try {
          const sessionCheck = await verifyActiveSupabaseSession();
          if (!sessionCheck.ok) {
            return { success: false, error: sessionCheck.error };
          }
          const { verifiedUserId, accessToken } = sessionCheck;

          const apiRes = await callResourcesApi(
            'DELETE',
            { resourceType: 'places', id: placeId },
            accessToken
          );

          if (apiRes.status === 503) {
            const { data: deletedRows, error: delErr } = await supabase
              .from('places')
              .delete()
              .eq('id', placeId)
              .eq('author_id', verifiedUserId)
              .select('id');

            if (delErr) {
              return {
                success: false,
                error: delErr.message || 'No se pudo eliminar el lugar en Supabase.',
              };
            }

            if (!deletedRows || deletedRows.length === 0) {
              return {
                success: false,
                error: 'No se pudo confirmar la eliminación del lugar en Supabase.',
              };
            }
          } else if (!apiRes.ok) {
            return {
              success: false,
              error: apiRes.data?.error || 'No se pudo eliminar el lugar en Supabase.',
            };
          }

          // Clean up place references inside user's stories tags without deleting stories or chapters
          for (const story of affectedOwnedStories) {
            if (!isUUID(story.id)) continue;
            const nextStory = {
              ...story,
              locations: story.locations.filter((id) => !idsToUnlink.has(String(id))),
            };
            const dbStory = toDbStory(nextStory, verifiedUserId);
            const { error: storyUpdateErr } = await supabase
              .from('stories')
              .update({
                tags: dbStory.tags,
                updated_at: dbStory.updated_at,
              })
              .eq('id', story.id)
              .eq('author_id', verifiedUserId);

            if (storyUpdateErr) {
              console.warn('Notice unlinking place from story in Supabase:', storyUpdateErr);
            }
          }
        } catch (err) {
          console.warn('Error deleting place in Supabase:', err);
          return { success: false, error: err?.message || 'Error al eliminar el lugar.' };
        }
      }

      const updated = places.filter((p) => String(p.id) !== String(placeId));
      const updatedStories = stories.map((s) =>
        Array.isArray(s.locations) && s.locations.some((id) => idsToUnlink.has(String(id)))
          ? {
              ...s,
              locations: s.locations.filter((id) => !idsToUnlink.has(String(id))),
            }
          : s
      );

      setPlaces(updated);
      setStories(updatedStories);
      if (typeof window !== 'undefined') {
        try {
          localStorage.setItem('rootshelf_places_data', JSON.stringify(updated));
          localStorage.setItem('rootshelf_stories_data', JSON.stringify(updatedStories));
        } catch (e) {}
      }

      if (isSupabaseActive) {
        setUserUsage((prev) => ({
          ...prev,
          places: countWorkspaceItems(updated, currentUser.id),
        }));
        await refreshUsageCounts(currentUser.id);
      } else if (currentUser?.id) {
        setUserUsage((prev) => ({
          ...prev,
          places: countWorkspaceItems(updated, currentUser.id),
        }));
      }

      return { success: true };
    },
    [
      places,
      stories,
      isAuthenticated,
      currentUser,
      isRecordOwner,
      canDeleteRecord,
      refreshUsageCounts,
      verifyActiveSupabaseSession,
      callResourcesApi,
    ]
  );

  // PRIMARY SUPABASE WRITES: Objects
  const saveObjects = useCallback(
    async (newObjects) => {
      const isSupabaseActive = isSupabaseConfigured() && supabase && isAuthenticated && isUUID(currentUser?.id);
      const prevIds = new Set(objects.map((o) => String(o.id)));
      const isCreatingNew = newObjects.some(
        (o) => (!isUUID(o.id) && !isDummyRecord(o)) || (!prevIds.has(String(o.id)) && !isDummyRecord(o))
      );

      if (isCreatingNew) {
        const check = checkResourceLimit('objects');
        if (!check.canCreate) {
          if (check.reason === 'limit_reached') {
            openPlanLimitModal('objects');
            return {
              success: false,
              limitReached: true,
              error: `Alcanzaste el límite de ${check.limit} objetos de tu plan.`,
            };
          }
          return {
            success: false,
            limitReached: false,
            error: check.isLoading
              ? 'Verificando el estado de tu plan. Intentá de nuevo en un instante.'
              : 'No pudimos verificar los límites de tu plan.',
          };
        }
      }

      const previousObjects = objects;

      if (isSupabaseActive) {
        const sessionCheck = await verifyActiveSupabaseSession();
        if (!sessionCheck.ok) {
          return { success: false, error: sessionCheck.error };
        }
        const { verifiedUserId, accessToken } = sessionCheck;

        const prevById = new Map(previousObjects.map((item) => [String(item.id), item]));
        const resolvedObjects = [];
        let createdId = null;

        try {
          for (const rawObj of newObjects) {
            const o = { ...rawObj };
            const isNew = !isUUID(o.id) && !isDummyRecord(o);
            const belongsToCurrentUser = Boolean(
              o.authorId && String(o.authorId) === String(verifiedUserId)
            );

            // Never mutate or overwrite shared dummy examples or other authors' rows
            if (!isNew && (!belongsToCurrentUser || isSharedDummyRecord(o, verifiedUserId))) {
              resolvedObjects.push(rawObj);
              continue;
            }

            if (isNew) {
              const apiRes = await callResourcesApi(
                'POST',
                { resourceType: 'objects', item: { ...o, authorId: verifiedUserId } },
                accessToken
              );

              if (apiRes.status !== 503) {
                if (!apiRes.ok || !apiRes.data?.item?.id) {
                  if (apiRes.data?.limitReached) {
                    openPlanLimitModal('objects');
                    await refreshUsageCounts(verifiedUserId);
                    return {
                      success: false,
                      limitReached: true,
                      error: apiRes.data?.error || 'Límite de objetos alcanzado.',
                    };
                  }
                  return {
                    success: false,
                    error: apiRes.data?.error || 'No se pudo guardar el objeto en Supabase.',
                  };
                }

                createdId = apiRes.data.item.id;
                resolvedObjects.push(apiRes.data.item);
              } else {
                const dbObj = toDbObject(o, verifiedUserId);
                delete dbObj.id;

                const { data: created, error: insertErr } = await supabase
                  .from('objects')
                  .insert(dbObj)
                  .select()
                  .single();

                if (insertErr || !created?.id) {
                  const isLimitError =
                    insertErr?.code === 'P0001' ||
                    insertErr?.message?.toLowerCase().includes('límite') ||
                    insertErr?.message?.toLowerCase().includes('limit');

                  if (isLimitError) {
                    openPlanLimitModal('objects');
                    await refreshUsageCounts(verifiedUserId);
                    return {
                      success: false,
                      limitReached: true,
                      error: 'Límite de objetos alcanzado en la base de datos.',
                    };
                  }
                  return {
                    success: false,
                    error: insertErr?.message || 'No se pudo guardar el objeto en Supabase.',
                  };
                }

                const formattedCreated = formatObject(created);
                createdId = formattedCreated.id;
                resolvedObjects.push(formattedCreated);
              }
            } else {
              const prevObj = prevById.get(String(o.id));
              if (prevObj && JSON.stringify(prevObj) === JSON.stringify(o)) {
                resolvedObjects.push(prevObj);
                continue;
              }

              const apiRes = await callResourcesApi(
                'PATCH',
                { resourceType: 'objects', item: { ...o, authorId: verifiedUserId } },
                accessToken
              );

              if (apiRes.status !== 503) {
                if (!apiRes.ok || !apiRes.data?.item?.id) {
                  return {
                    success: false,
                    error: apiRes.data?.error || 'No se pudo actualizar el objeto en Supabase.',
                  };
                }
                resolvedObjects.push(apiRes.data.item);
              } else {
                const dbObj = toDbObject(o, verifiedUserId);
                delete dbObj.id;
                if (!isUUID(o.storyId)) {
                  dbObj.story_id = null;
                }

                const { data: updated, error: updateErr } = await supabase
                  .from('objects')
                  .update(dbObj)
                  .eq('id', o.id)
                  .eq('author_id', verifiedUserId)
                  .select()
                  .single();

                if (updateErr || !updated) {
                  return {
                    success: false,
                    error: updateErr?.message || 'No se pudo actualizar el objeto en Supabase.',
                  };
                }

                resolvedObjects.push(formatObject(updated));
              }
            }
          }

          const finalObjects = filterWorkspaceItems(resolvedObjects, verifiedUserId);
          setObjects(finalObjects);
          if (typeof window !== 'undefined') {
            try {
              localStorage.setItem('rootshelf_objects_data', JSON.stringify(finalObjects));
            } catch (e) {}
          }
          setUserUsage((prev) => ({
            ...prev,
            objects: countWorkspaceItems(finalObjects, verifiedUserId),
          }));
          await refreshUsageCounts(verifiedUserId);
          return { success: true, createdId, items: finalObjects };
        } catch (err) {
          console.warn('Error saving object to Supabase:', err);
          return { success: false, error: err?.message || 'Error inesperado al guardar objeto.' };
        }
      }

      let offlineCreatedId = null;
      const normalizedOffline = deduplicateById(
        newObjects.map((o) => {
          if (!o.authorId && currentUser?.id && !isDummyRecord(o)) {
            if (!offlineCreatedId) offlineCreatedId = o.id;
            return { ...o, authorId: currentUser.id };
          }
          return o;
        })
      );
      setObjects(normalizedOffline);
      if (typeof window !== 'undefined') {
        try {
          localStorage.setItem('rootshelf_objects_data', JSON.stringify(normalizedOffline));
        } catch (e) {}
      }
      if (currentUser?.id) {
        setUserUsage((prev) => ({
          ...prev,
          objects: countWorkspaceItems(normalizedOffline, currentUser.id),
        }));
      }
      return { success: true, createdId: offlineCreatedId, items: normalizedOffline };
    },
    [
      objects,
      isAuthenticated,
      currentUser,
      checkResourceLimit,
      openPlanLimitModal,
      refreshUsageCounts,
      verifyActiveSupabaseSession,
      callResourcesApi,
    ]
  );

  // DELETE Object
  const deleteObject = useCallback(
    async (objId) => {
      const target = objects.find((o) => String(o.id) === String(objId));
      if (!target) {
        return { success: false, error: 'No se encontró el objeto a eliminar.' };
      }
      if (!canDeleteRecord(target)) {
        return { success: false, error: 'No tenés permiso para eliminar este objeto.' };
      }

      const idsToUnlink = new Set(
        [String(objId), ...(target.mockId ? [String(target.mockId)] : [])]
      );
      const isSupabaseActive = isSupabaseConfigured() && supabase && isAuthenticated && isUUID(currentUser?.id);

      if (isSupabaseActive && isUUID(objId)) {
        try {
          const sessionCheck = await verifyActiveSupabaseSession();
          if (!sessionCheck.ok) {
            return { success: false, error: sessionCheck.error };
          }
          const { verifiedUserId, accessToken } = sessionCheck;

          const apiRes = await callResourcesApi(
            'DELETE',
            { resourceType: 'objects', id: objId },
            accessToken
          );

          if (apiRes.status === 503) {
            const { data: deletedRows, error: delErr } = await supabase
              .from('objects')
              .delete()
              .eq('id', objId)
              .eq('author_id', verifiedUserId)
              .select('id');

            if (delErr) {
              return {
                success: false,
                error: delErr.message || 'No se pudo eliminar el objeto en Supabase.',
              };
            }

            if (!deletedRows || deletedRows.length === 0) {
              return {
                success: false,
                error: 'No se pudo confirmar la eliminación del objeto en Supabase.',
              };
            }
          } else if (!apiRes.ok) {
            return {
              success: false,
              error: apiRes.data?.error || 'No se pudo eliminar el objeto en Supabase.',
            };
          }
        } catch (err) {
          console.warn('Error deleting object in Supabase:', err);
          return { success: false, error: err?.message || 'Error al eliminar el objeto.' };
        }
      }

      const updated = objects.filter((o) => String(o.id) !== String(objId));
      const updatedStories = stories.map((s) =>
        Array.isArray(s.objects) && s.objects.some((id) => idsToUnlink.has(String(id)))
          ? {
              ...s,
              objects: s.objects.filter((id) => !idsToUnlink.has(String(id))),
            }
          : s
      );

      setObjects(updated);
      setStories(updatedStories);
      if (typeof window !== 'undefined') {
        try {
          localStorage.setItem('rootshelf_objects_data', JSON.stringify(updated));
          localStorage.setItem('rootshelf_stories_data', JSON.stringify(updatedStories));
        } catch (e) {}
      }

      if (isSupabaseActive) {
        setUserUsage((prev) => ({
          ...prev,
          objects: countWorkspaceItems(updated, currentUser.id),
        }));
        await refreshUsageCounts(currentUser.id);
      } else if (currentUser?.id) {
        setUserUsage((prev) => ({
          ...prev,
          objects: countWorkspaceItems(updated, currentUser.id),
        }));
      }

      return { success: true };
    },
    [
      objects,
      stories,
      isAuthenticated,
      currentUser,
      canDeleteRecord,
      refreshUsageCounts,
      verifyActiveSupabaseSession,
      callResourcesApi,
    ]
  );

  // Save Notes (Workspace scratchpad, isolated per user in localStorage)
  const saveNotes = useCallback(
    (newNotes) => {
      const nextNotes = Array.isArray(newNotes) ? newNotes : [];
      const isAdding = nextNotes.length > notes.length;

      if (isAdding) {
        const check = checkResourceLimit('notes');
        if (!check.canCreate) {
          if (check.reason === 'limit_reached') {
            openPlanLimitModal('notes');
            return {
              success: false,
              limitReached: true,
              error: `Alcanzaste el límite de ${check.limit} notas de tu plan.`,
            };
          }
          return {
            success: false,
            limitReached: false,
            error:
              check.reason === 'unauthenticated'
                ? 'Iniciá sesión para guardar notas.'
                : check.isLoading
                ? 'Verificando el estado de tu plan. Intentá de nuevo en un instante.'
                : 'No pudimos verificar los límites de tu plan.',
          };
        }
      }

      setNotes(nextNotes);
      setUserUsage((prev) => ({
        ...prev,
        notes: nextNotes.length,
      }));
      if (typeof window !== 'undefined') {
        try {
          localStorage.setItem(getNotesStorageKey(currentUser?.id), JSON.stringify(nextNotes));
        } catch (e) {}
      }
      return { success: true, notes: nextNotes };
    },
    [notes.length, currentUser?.id, checkResourceLimit, openPlanLimitModal]
  );

  // Save Folders (Local workspace organization, isolated per user in localStorage)
  const saveFolders = useCallback(
    (newFolders) => {
      const incoming = Array.isArray(newFolders) ? newFolders : [];
      const customOnly = incoming.filter((f) => f && f.id && !INITIAL_FOLDER_IDS.has(f.id));
      const normalizedFolders = [...initialFolders, ...customOnly];

      const prevCustomCount = countCustomFolders(folders);
      const nextCustomCount = countCustomFolders(normalizedFolders);

      if (nextCustomCount > prevCustomCount) {
        const check = checkResourceLimit('folders');
        if (!check.canCreate) {
          if (check.reason === 'limit_reached') {
            openPlanLimitModal('folders');
            return {
              success: false,
              limitReached: true,
              error: `Alcanzaste el límite de ${check.limit} carpetas de tu plan.`,
            };
          }
          return {
            success: false,
            limitReached: false,
            error:
              check.reason === 'unauthenticated'
                ? 'Iniciá sesión para crear carpetas.'
                : check.isLoading
                ? 'Verificando el estado de tu plan. Intentá de nuevo en un instante.'
                : 'No pudimos verificar los límites de tu plan.',
          };
        }
      }

      setFolders(normalizedFolders);
      setUserUsage((prev) => ({
        ...prev,
        folders: nextCustomCount,
      }));
      if (typeof window !== 'undefined') {
        try {
          localStorage.setItem(
            getFoldersStorageKey(currentUser?.id),
            JSON.stringify(normalizedFolders)
          );
        } catch (e) {}
      }
      return { success: true, folders: normalizedFolders };
    },
    [folders, currentUser?.id, checkResourceLimit, openPlanLimitModal]
  );

  // Favorites / Saved Stories Library handling (Supabase `favorites` table)
  const setFavoritePending = useCallback((storyIdStr, pending) => {
    if (pending) {
      pendingFavoritesRef.current.add(storyIdStr);
    } else {
      pendingFavoritesRef.current.delete(storyIdStr);
    }
    setPendingFavoriteIds(Array.from(pendingFavoritesRef.current));
  }, []);

  const saveFavoriteStory = useCallback(
    async (storyId) => {
      const idStr = String(storyId || '').trim();
      if (!isAuthenticated || !currentUser?.id) {
        setShowAuthPrompt(true);
        return {
          success: false,
          requiresAuth: true,
          error: 'Iniciá sesión para guardar historias en tu biblioteca.',
        };
      }

      if (!idStr) {
        return { success: false, error: 'Historia inválida.' };
      }

      if (pendingFavoritesRef.current.has(idStr)) {
        return { success: false, pending: true };
      }

      if (favoritesRef.current.some((id) => String(id) === idStr)) {
        return { success: true, saved: true, alreadySaved: true };
      }

      const targetStory = stories.find((s) => String(s.id) === idStr);
      if (targetStory && targetStory.isDraft && !isStoryOwner(targetStory)) {
        return {
          success: false,
          error: 'Solo podés guardar historias que estén publicadas.',
        };
      }

      const isSupabaseActive = isSupabaseConfigured() && supabase;
      setFavoritePending(idStr, true);

      try {
        if (isSupabaseActive) {
          if (!isUUID(currentUser.id) || !isUUID(idStr)) {
            return {
              success: false,
              error: 'No se pudo identificar la historia o la sesión en Supabase.',
            };
          }

          const sessionCheck = await verifyActiveSupabaseSession();
          if (!sessionCheck.ok) {
            return { success: false, error: sessionCheck.error };
          }
          const { verifiedUserId } = sessionCheck;

          const { data: existingFav, error: checkErr } = await supabase
            .from('favorites')
            .select('id, story_id')
            .eq('user_id', verifiedUserId)
            .eq('story_id', idStr)
            .limit(1)
            .maybeSingle();

          if (checkErr) {
            return {
              success: false,
              error:
                checkErr.message ||
                'No se pudo verificar si la historia ya estaba guardada.',
            };
          }

          if (!existingFav) {
            const { error: insertErr } = await supabase.from('favorites').insert({
              user_id: verifiedUserId,
              story_id: idStr,
            });

            if (insertErr && insertErr.code !== '23505') {
              return {
                success: false,
                error: insertErr.message || 'No se pudo guardar la historia en Supabase.',
              };
            }
          }
        }

        setFavorites((prev) => {
          const next = [idStr, ...prev.filter((id) => String(id) !== idStr)];
          if (typeof window !== 'undefined') {
            try {
              localStorage.setItem('rootshelf_favorites_data', JSON.stringify(next));
            } catch (e) {}
          }
          return next;
        });

        return { success: true, saved: true };
      } catch (err) {
        console.warn('Supabase saveFavoriteStory notice:', err);
        return {
          success: false,
          error: err?.message || 'Error inesperado al guardar la historia.',
        };
      } finally {
        setFavoritePending(idStr, false);
      }
    },
    [
      isAuthenticated,
      currentUser?.id,
      stories,
      isStoryOwner,
      verifyActiveSupabaseSession,
      setFavoritePending,
    ]
  );

  const removeFavoriteStory = useCallback(
    async (storyId) => {
      const idStr = String(storyId || '').trim();
      if (!isAuthenticated || !currentUser?.id) {
        setShowAuthPrompt(true);
        return {
          success: false,
          requiresAuth: true,
          error: 'Iniciá sesión para gestionar tu biblioteca.',
        };
      }

      if (!idStr) {
        return { success: false, error: 'Historia inválida.' };
      }

      if (pendingFavoritesRef.current.has(idStr)) {
        return { success: false, pending: true };
      }

      const isSupabaseActive = isSupabaseConfigured() && supabase;
      setFavoritePending(idStr, true);

      try {
        if (isSupabaseActive) {
          if (!isUUID(currentUser.id) || !isUUID(idStr)) {
            return {
              success: false,
              error: 'No se pudo identificar la historia o la sesión en Supabase.',
            };
          }

          const sessionCheck = await verifyActiveSupabaseSession();
          if (!sessionCheck.ok) {
            return { success: false, error: sessionCheck.error };
          }
          const { verifiedUserId } = sessionCheck;

          const { error: deleteErr } = await supabase
            .from('favorites')
            .delete()
            .eq('user_id', verifiedUserId)
            .eq('story_id', idStr);

          if (deleteErr) {
            return {
              success: false,
              error:
                deleteErr.message ||
                'No se pudo quitar la historia de tu colección en Supabase.',
            };
          }
        }

        setFavorites((prev) => {
          const next = prev.filter((id) => String(id) !== idStr);
          if (typeof window !== 'undefined') {
            try {
              localStorage.setItem('rootshelf_favorites_data', JSON.stringify(next));
            } catch (e) {}
          }
          return next;
        });

        return { success: true, saved: false };
      } catch (err) {
        console.warn('Supabase removeFavoriteStory notice:', err);
        return {
          success: false,
          error: err?.message || 'Error inesperado al quitar la historia.',
        };
      } finally {
        setFavoritePending(idStr, false);
      }
    },
    [isAuthenticated, currentUser?.id, verifyActiveSupabaseSession, setFavoritePending]
  );

  const toggleFavorite = useCallback(
    async (storyId) => {
      const idStr = String(storyId || '').trim();
      if (!isAuthenticated || !currentUser?.id) {
        setShowAuthPrompt(true);
        return {
          success: false,
          requiresAuth: true,
          error: 'Iniciá sesión para guardar historias en tu biblioteca.',
        };
      }
      const isFav = favoritesRef.current.some((id) => String(id) === idStr);
      if (isFav) {
        return removeFavoriteStory(idStr);
      }
      return saveFavoriteStory(idStr);
    },
    [isAuthenticated, currentUser?.id, removeFavoriteStory, saveFavoriteStory]
  );

  const isFavorite = useCallback(
    (storyId) => {
      if (!isAuthenticated || !storyId) return false;
      return favorites.some((id) => String(id) === String(storyId));
    },
    [isAuthenticated, favorites]
  );

  const savedStories = useMemo(() => {
    if (!isAuthenticated || !currentUser?.id) return [];
    const storyById = new Map(stories.map((s) => [String(s.id), s]));
    const seen = new Set();
    const result = [];
    for (const favId of favorites) {
      const key = String(favId);
      if (seen.has(key)) continue;
      const story = storyById.get(key);
      if (!story) continue;
      if (story.isDraft && !isStoryOwner(story)) continue;
      seen.add(key);
      result.push(story);
    }
    return result;
  }, [isAuthenticated, currentUser?.id, stories, favorites, isStoryOwner]);

  // Reading Progress handling
  const updateReadingProgress = useCallback(
    async (storyId, chapterId) => {
      const sId = String(storyId);
      const cId = chapterId ? String(chapterId) : null;
      const now = new Date().toISOString();

      const updatedMap = {
        ...readingProgress,
        [sId]: {
          chapterId: cId,
          lastReadAt: now,
        },
      };

      setReadingProgress(updatedMap);
      if (typeof window !== 'undefined') {
        try {
          localStorage.setItem('rootshelf_progress_data', JSON.stringify(updatedMap));
        } catch (e) {}
      }

      if (isSupabaseConfigured() && supabase && isAuthenticated && isUUID(currentUser?.id) && isUUID(sId)) {
        try {
          await supabase.from('reading_progress').upsert({
            user_id: currentUser.id,
            story_id: sId,
            chapter_id: isUUID(cId) ? cId : null,
            last_read_at: now,
            updated_at: now,
          });
        } catch (e) {
          console.warn('Supabase updateReadingProgress notice:', e);
        }
      }
    },
    [readingProgress, isAuthenticated, currentUser]
  );

  const getReadingProgress = useCallback(
    (storyId) => {
      return readingProgress[String(storyId)] || null;
    },
    [readingProgress]
  );

  // Log In: supports email or username + password
  const login = useCallback(
    async (identifier, password) => {
      setAuthLoading(true);
      setAuthError(null);
      const trimmed = (identifier || '').trim();

      // If Supabase is configured, authenticate via Supabase Auth
      if (isSupabaseConfigured() && supabase) {
        try {
          if (!trimmed) {
            setAuthError('Por favor ingresá tu correo electrónico.');
            setAuthLoading(false);
            return { success: false, error: 'Por favor ingresá tu correo electrónico.' };
          }

          // Para preservar privacidad y evitar consultas inválidas a columnas inexistentes,
          // el inicio de sesión se realiza con el correo electrónico registrado.
          if (!trimmed.includes('@')) {
            const msg = 'Por favor ingresá tu correo electrónico registrado para iniciar sesión.';
            setAuthError(msg);
            setAuthLoading(false);
            return { success: false, error: msg };
          }

          const { data, error } = await supabase.auth.signInWithPassword({
            email: trimmed,
            password,
          });

          if (error) {
            let msg = error.message;
            if (msg.includes('Invalid login credentials')) {
              msg = 'Correo electrónico o contraseña incorrectos.';
            } else if (msg.includes('Email not confirmed')) {
              msg = 'Por favor confirmá tu correo electrónico antes de ingresar. Revisá tu casilla de correo.';
            }
            setAuthError(msg);
            setAuthLoading(false);
            return { success: false, error: msg };
          }

          // Ensure profile exists without overwriting existing profile data
          activeUserIdRef.current = data.user.id;
          ensuredProfileUserIdRef.current = null;
          setProfileError(null);
          setSubscription(null);
          setHasLoadedSubscription(false);
          setSubscriptionError(null);
          setIsLoadingSubscription(true);

          const { profile, error: profErr } = await ensureUserProfile(data.user);
          if (profErr) {
            setProfileError(profErr);
          }

          const formatted = formatProfile(profile, data.user);
          setCurrentUser(formatted);
          setIsAuthenticated(true);

          if (typeof window !== 'undefined') {
            localStorage.setItem('rootshelf_session_active', 'true');
            localStorage.setItem('rootshelf_user_id', formatted.id);
            localStorage.setItem('rootshelf_username', formatted.username);
            localStorage.setItem('rootshelf_useremail', formatted.email);
            localStorage.setItem('rootshelf_userbio', formatted.bio);
            localStorage.setItem('rootshelf_userstatus', formatted.status);
          }

          loadUserLocalWorkspace(data.user.id);

          // Refresh all data from Supabase
          await refreshFromSupabase(data.user.id);

          setAuthLoading(false);
          return { success: true, user: data.user, profileError: profErr || null };
        } catch (err) {
          const message = err.message || 'Error al iniciar sesión.';
          setAuthError(message);
          setAuthLoading(false);
          return { success: false, error: message };
        }
      }

      // Offline / LocalStorage fallback
      const finalId = 'user_' + trimmed.toLowerCase().replace(/[^a-z0-9]/g, '_');
      const finalUsername = trimmed.includes('@') ? trimmed.split('@')[0] : trimmed;

      const updatedUser = {
        id: finalId,
        username: finalUsername,
        email: trimmed.includes('@') ? trimmed : '',
        avatar: '',
        bio: 'Lector y creador de historias en RootShelf.',
        status: 'Disponible',
      };

      setCurrentUser(updatedUser);
      setIsAuthenticated(true);

      if (typeof window !== 'undefined') {
        localStorage.setItem('rootshelf_session_active', 'true');
        localStorage.setItem('rootshelf_user_id', finalId);
        localStorage.setItem('rootshelf_username', finalUsername);
      }

      loadUserLocalWorkspace(finalId);

      setAuthLoading(false);
      return { success: true };
    },
    [refreshFromSupabase, ensureUserProfile, loadUserLocalWorkspace]
  );

  // Register: creates user in Supabase Auth with email confirmation support
  const register = useCallback(
    async (userData) => {
      setAuthLoading(true);
      setAuthError(null);

      // If Supabase is configured, register via Supabase Auth
      if (isSupabaseConfigured() && supabase) {
        try {
          const emailRedirectTo =
            typeof window !== 'undefined'
              ? `${window.location.origin}/auth/confirm`
              : undefined;

          const { data, error } = await supabase.auth.signUp({
            email: userData.email,
            password: userData.password,
            options: {
              emailRedirectTo,
              data: {
                username: userData.username,
                first_name: userData.firstName,
                last_name: userData.lastName,
                birth_day: userData.birthDay,
                birth_month: userData.birthMonth,
                birth_year: userData.birthYear,
              },
            },
          });

          if (error) {
            let msg = error.message;
            if (msg.includes('User already registered')) {
              msg = 'Ya existe una cuenta registrada con este correo.';
            } else if (msg.includes('Password should be at least')) {
              msg = 'La contraseña debe tener al menos 6 caracteres.';
            }
            setAuthError(msg);
            setAuthLoading(false);
            return { success: false, error: msg };
          }

          // Case A: User registered with confirmed session (auto-confirm or local)
          if (data?.session && data?.user) {
            activeUserIdRef.current = data.user.id;
            ensuredProfileUserIdRef.current = null;
            setProfileError(null);
            setSubscription(null);
            setHasLoadedSubscription(false);
            setSubscriptionError(null);
            setIsLoadingSubscription(true);

            const { profile: ensuredProfile, error: profErr } = await ensureUserProfile(data.user);
            if (profErr) {
              setProfileError(profErr);
            }

            const formatted = formatProfile(ensuredProfile, data.user);
            setCurrentUser(formatted);
            setIsAuthenticated(true);

            if (typeof window !== 'undefined') {
              localStorage.setItem('rootshelf_session_active', 'true');
              localStorage.setItem('rootshelf_user_id', formatted.id);
              localStorage.setItem('rootshelf_username', formatted.username);
              localStorage.setItem('rootshelf_useremail', formatted.email);
              localStorage.setItem('rootshelf_userbio', formatted.bio);
              localStorage.setItem('rootshelf_userstatus', formatted.status);
            }

            loadUserLocalWorkspace(data.user.id);
            await refreshFromSupabase(data.user.id);
            setAuthLoading(false);
            return { success: true, needsConfirmation: false, user: data.user };
          }

          // Case B: User registered and REQUIRES email confirmation
          // No creamos sesión falsa en cliente ni intentamos insertar con rol anónimo.
          // El perfil se creará vía Trigger al crearse el usuario o al confirmar.
          setAuthLoading(false);
          return {
            success: true,
            needsConfirmation: true,
            user: data.user,
            email: userData.email,
          };
        } catch (err) {
          const message = err.message || 'Error al registrar usuario.';
          setAuthError(message);
          setAuthLoading(false);
          return { success: false, error: message };
        }
      }

      // Offline / LocalStorage fallback
      const finalId = 'user_' + Date.now();
      const finalUsername = (userData.username || userData.firstName || 'Usuario').trim();

      const updatedUser = {
        id: finalId,
        username: finalUsername,
        email: userData.email || '',
        firstName: userData.firstName || '',
        lastName: userData.lastName || '',
        avatar: '',
        bio: 'Lector y creador de historias en RootShelf.',
        status: 'Disponible',
      };

      setCurrentUser(updatedUser);
      setIsAuthenticated(true);

      if (typeof window !== 'undefined') {
        localStorage.setItem('rootshelf_session_active', 'true');
        localStorage.setItem('rootshelf_user_id', finalId);
        localStorage.setItem('rootshelf_username', finalUsername);
        localStorage.setItem('rootshelf_useremail', updatedUser.email);
        localStorage.setItem('rootshelf_userbio', updatedUser.bio);
        localStorage.setItem('rootshelf_userstatus', updatedUser.status);
        localStorage.setItem('rootshelf_user_profile', JSON.stringify(userData));
      }

      loadUserLocalWorkspace(finalId);
      setAuthLoading(false);
      return { success: true, needsConfirmation: false };
    },
    [refreshFromSupabase, ensureUserProfile, loadUserLocalWorkspace]
  );

  // Password Reset / Recovery via Supabase
  const resetPassword = useCallback(async (email) => {
    if (!isSupabaseConfigured() || !supabase) {
      return { success: false, error: 'Servicio de autenticación no disponible.' };
    }
    try {
      const emailRedirectTo =
        typeof window !== 'undefined'
          ? `${window.location.origin}/auth/confirm?type=recovery`
          : undefined;

      const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
        redirectTo: emailRedirectTo,
      });

      if (error) {
        return { success: false, error: error.message };
      }
      return { success: true };
    } catch (err) {
      return { success: false, error: err.message || 'Error al enviar enlace de recuperación.' };
    }
  }, []);

  // Logout - strictly resets auth session and localStorage
  const logout = useCallback(async () => {
    activeUserIdRef.current = null;
    ensuredProfileUserIdRef.current = null;
    subRequestSeqRef.current++;
    dataRequestSeqRef.current++;

    if (isSupabaseConfigured() && supabase) {
      try {
        await supabase.auth.signOut();
      } catch (err) {
        console.warn('Error signing out of Supabase:', err);
      }
    }

    setIsAuthenticated(false);
    setCurrentUser(null);
    setProfileError(null);
    setSubscription(null);
    setHasLoadedSubscription(false);
    setSubscriptionError(null);
    setIsLoadingSubscription(false);
    setIsRefreshingSubscription(false);
    setFavorites([]);
    setReadingProgress({});
    pendingFavoritesRef.current.clear();
    setPendingFavoriteIds([]);
    resetUserLocalWorkspace();
    if (typeof window !== 'undefined') {
      localStorage.setItem('rootshelf_session_active', 'false');
      localStorage.removeItem('rootshelf_user_id');
      localStorage.removeItem('rootshelf_username');
      localStorage.removeItem('rootshelf_useremail');
      localStorage.removeItem('rootshelf_userbio');
      localStorage.removeItem('rootshelf_userstatus');
      localStorage.removeItem('rootshelf_useravatar');
      localStorage.removeItem('rootshelf_stories_data');
      localStorage.removeItem('rootshelf_characters_data');
      localStorage.removeItem('rootshelf_places_data');
      localStorage.removeItem('rootshelf_objects_data');
      localStorage.removeItem('rootshelf_favorites_data');
      localStorage.removeItem('rootshelf_progress_data');
    }
    refreshFromSupabase(null);
  }, [refreshFromSupabase, resetUserLocalWorkspace]);

  // Update Profile
  const updateProfile = useCallback(
    async (fields) => {
      setCurrentUser((prev) => {
        const updated = { ...prev, ...fields };
        if (typeof window !== 'undefined') {
          if (fields.username) localStorage.setItem('rootshelf_username', fields.username);
          if (fields.bio) localStorage.setItem('rootshelf_userbio', fields.bio);
          if (fields.status) localStorage.setItem('rootshelf_userstatus', fields.status);
          if (fields.avatar) localStorage.setItem('rootshelf_useravatar', fields.avatar);
        }
        return updated;
      });

      if (isSupabaseConfigured() && supabase && isUUID(currentUser?.id)) {
        try {
          const profilePayload = toDbProfile({
            ...currentUser,
            ...fields,
          });

          await supabase
            .from('profiles')
            .update(profilePayload)
            .eq('id', currentUser.id);
        } catch (err) {
          console.warn('Error updating profile in Supabase:', err);
        }
      }
    },
    [currentUser]
  );

  // Mercado Pago: Start Premium Monthly Checkout ($3.500 ARS/mes)
  const startPremiumCheckout = useCallback(async () => {
    if (!isSupabaseConfigured() || !supabase) {
      return {
        success: false,
        error: 'El servicio de suscripciones requiere conexión con Supabase.',
      };
    }

    try {
      const {
        data: { session },
      } = await supabase.auth.getSession();

      if (!session?.access_token) {
        return {
          success: false,
          requiresAuth: true,
          error: 'Iniciá sesión para contratar RootShelf Premium.',
        };
      }

      const res = await fetch('/api/subscriptions/create', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${session.access_token}`,
        },
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        return {
          success: false,
          error: data?.error || 'No se pudo iniciar el proceso de pago en Mercado Pago.',
        };
      }

      return {
        success: true,
        initPoint: data.init_point,
        preapprovalId: data.preapproval_id,
        status: data.status,
        environment: data.environment,
      };
    } catch (err) {
      return {
        success: false,
        error: err?.message || 'Error de red al iniciar el checkout de Mercado Pago.',
      };
    }
  }, []);

  // Mercado Pago: Verify subscription directly against MP API via server route
  const verifyMercadoPagoSubscription = useCallback(
    async ({ preapprovalId = null } = {}) => {
      if (!isSupabaseConfigured() || !supabase) {
        return {
          success: false,
          error: 'Servicio de verificación no disponible.',
        };
      }

      try {
        const {
          data: { session },
        } = await supabase.auth.getSession();

        if (!session?.access_token) {
          return {
            success: false,
            requiresAuth: true,
            error: 'Iniciá sesión para verificar tu suscripción.',
          };
        }

        const res = await fetch('/api/subscriptions/verify', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${session.access_token}`,
          },
          body: JSON.stringify(preapprovalId ? { preapprovalId } : {}),
        });

        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          return {
            success: false,
            error: data?.error || 'No se pudo verificar la suscripción con Mercado Pago.',
          };
        }

        if (data?.subscription) {
          setSubscription(data.subscription);
          setHasLoadedSubscription(true);
          setSubscriptionError(null);
          await refreshSubscription({
            userId: session.user?.id || currentUser?.id,
            silent: true,
          });
        }

        return {
          success: true,
          verified: Boolean(data?.verified),
          hasMercadoPagoSubscription: Boolean(data?.hasMercadoPagoSubscription),
          pendingVerification: Boolean(data?.pendingVerification),
          isActivePremium: Boolean(data?.isActivePremium),
          mpStatus: data?.mpStatus || null,
          subscription: data?.subscription || null,
        };
      } catch (err) {
        return {
          success: false,
          error: err?.message || 'Error de red al verificar la suscripción.',
        };
      }
    },
    [currentUser?.id, refreshSubscription]
  );

  // Mercado Pago: Cancel active subscription cleanly without deleting user content
  const cancelMercadoPagoSubscription = useCallback(async () => {
    if (!isSupabaseConfigured() || !supabase) {
      return {
        success: false,
        error: 'Servicio de cancelación no disponible.',
      };
    }

    try {
      const {
        data: { session },
      } = await supabase.auth.getSession();

      if (!session?.access_token) {
        return {
          success: false,
          requiresAuth: true,
          error: 'Iniciá sesión para cancelar tu suscripción.',
        };
      }

      const res = await fetch('/api/subscriptions/cancel', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${session.access_token}`,
        },
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        return {
          success: false,
          error: data?.error || 'No se pudo cancelar tu suscripción en Mercado Pago.',
        };
      }

      if (data?.subscription) {
        setSubscription(data.subscription);
        setHasLoadedSubscription(true);
        setSubscriptionError(null);
        await refreshSubscription({
          userId: session.user?.id || currentUser?.id,
          silent: true,
        });
      }

      return {
        success: true,
        mpStatus: data?.mpStatus || 'cancelled',
        subscription: data?.subscription || null,
      };
    } catch (err) {
      return {
        success: false,
        error: err?.message || 'Error de red al cancelar la suscripción.',
      };
    }
  }, [currentUser?.id, refreshSubscription]);

  return (
    <RootShelfContext.Provider
      value={{
        isMounted,
        isAuthenticated,
        authLoading,
        authError,
        setAuthError,
        profileError,
        dbLoading,
        currentUser,
        showAuthPrompt,
        setShowAuthPrompt,
        searchQuery,
        setSearchQuery,
        stories,
        characters,
        places,
        objects,
        workspaceCharacters,
        workspacePlaces,
        workspaceObjects,
        folders,
        notes,
        favorites,
        savedStories,
        pendingFavoriteIds,
        saveFavoriteStory,
        removeFavoriteStory,
        toggleFavorite,
        isFavorite,
        readingProgress,
        updateReadingProgress,
        getReadingProgress,
        isRecordOwner,
        isStoryOwner,
        isDummyRecord,
        isWorkspaceResource,
        canDeleteRecord,
        getLinkedStories,
        login,
        register,
        logout,
        updateProfile,
        saveStories,
        deleteStory,
        saveCharacters,
        deleteCharacter,
        savePlaces,
        deleteObject,
        saveObjects,
        deletePlace,
        saveNotes,
        saveFolders,
        refreshFromSupabase,
        resetPassword,
        // Freemium Subscription & Limits (Unified Single Source of Truth)
        subscription,
        planTier,
        subscriptionStatus,
        isPremium,
        planLimits,
        allPlanLimits,
        isLoadingSubscription,
        isRefreshingSubscription,
        subscriptionLoading: isLoadingSubscription,
        subscriptionError,
        limitsLoading,
        limitsError,
        refreshSubscription,
        retrySubscription,
        userUsage,
        planLimitModal,
        openPlanLimitModal,
        closePlanLimitModal,
        checkResourceLimit,
        refreshUsageCounts,
        // Mercado Pago Subscriptions API
        startPremiumCheckout,
        verifyMercadoPagoSubscription,
        cancelMercadoPagoSubscription,
      }}
    >
      {children}
    </RootShelfContext.Provider>
  );
}

export function useRootShelf() {
  const ctx = useContext(RootShelfContext);
  if (!ctx) {
    throw new Error('useRootShelf must be used within a RootShelfProvider');
  }
  return ctx;
}
