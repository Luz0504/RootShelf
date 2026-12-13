'use client';

import React, { useEffect } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { useRootShelf } from '../../../../src/context/RootShelfContext';
import { CharacterForm } from '../../../../src/components/CharacterForm';

export default function CharacterEditPage() {
  const params = useParams();
  const router = useRouter();
  const charId = params?.id;

  const {
    workspaceCharacters,
    isAuthenticated,
    isMounted,
    isWorkspaceResource,
    setShowAuthPrompt,
  } = useRootShelf();
  const character = workspaceCharacters.find((c) => String(c.id) === String(charId));

  useEffect(() => {
    if (isMounted) {
      if (!isAuthenticated) {
        setShowAuthPrompt(true);
        router.push('/');
        return;
      }
      if (character && !isWorkspaceResource(character)) {
        router.push('/characters');
      }
    }
  }, [isMounted, isAuthenticated, character, isWorkspaceResource, router, setShowAuthPrompt]);

  if (!isMounted || !isAuthenticated) return null;
  if (!character || !isWorkspaceResource(character)) return null;

  return <CharacterForm initialCharacter={character} />;
}

