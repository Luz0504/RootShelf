'use client';

import React, { useEffect } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { useRootShelf } from '../../../../src/context/RootShelfContext';
import { PlaceForm } from '../../../../src/components/PlaceForm';

export default function PlaceEditPage() {
  const params = useParams();
  const router = useRouter();
  const placeId = params?.id;

  const {
    workspacePlaces,
    isAuthenticated,
    isMounted,
    isWorkspaceResource,
    setShowAuthPrompt,
  } = useRootShelf();
  const place = workspacePlaces.find((p) => String(p.id) === String(placeId));

  useEffect(() => {
    if (isMounted) {
      if (!isAuthenticated) {
        setShowAuthPrompt(true);
        router.push('/');
        return;
      }
      if (place && !isWorkspaceResource(place)) {
        router.push('/places');
      }
    }
  }, [isMounted, isAuthenticated, place, isWorkspaceResource, router, setShowAuthPrompt]);

  if (!isMounted || !isAuthenticated) return null;
  if (!place || !isWorkspaceResource(place)) return null;

  return <PlaceForm initialPlace={place} />;
}

