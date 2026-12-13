'use client';

import React, { useEffect } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { useRootShelf } from '../../../../src/context/RootShelfContext';
import { ObjectForm } from '../../../../src/components/ObjectForm';

export default function ObjectEditPage() {
  const params = useParams();
  const router = useRouter();
  const objId = params?.id;

  const {
    workspaceObjects,
    isAuthenticated,
    isMounted,
    isWorkspaceResource,
    setShowAuthPrompt,
  } = useRootShelf();
  const obj = workspaceObjects.find((o) => String(o.id) === String(objId));

  useEffect(() => {
    if (isMounted) {
      if (!isAuthenticated) {
        setShowAuthPrompt(true);
        router.push('/');
        return;
      }
      if (obj && !isWorkspaceResource(obj)) {
        router.push('/objects');
      }
    }
  }, [isMounted, isAuthenticated, obj, isWorkspaceResource, router, setShowAuthPrompt]);

  if (!isMounted || !isAuthenticated) return null;
  if (!obj || !isWorkspaceResource(obj)) return null;

  return <ObjectForm initialObject={obj} />;
}

