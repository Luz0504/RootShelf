import { NextResponse } from 'next/server';
import { getAuthenticatedUserFromRequest, getSupabaseAdmin } from '../../../src/lib/supabaseAdmin';
import {
  DUMMY_AUTHOR_ID,
  isUUID,
  toDbProfile,
  formatCharacter,
  toDbCharacter,
  formatPlace,
  toDbPlace,
  formatObject,
  toDbObject,
} from '../../../src/lib/supabase';

export const dynamic = 'force-dynamic';

const RESOURCE_CONFIG = {
  characters: {
    table: 'characters',
    singularLabel: 'personaje',
    pluralLabel: 'personajes',
    toDb: toDbCharacter,
    format: formatCharacter,
  },
  places: {
    table: 'places',
    singularLabel: 'lugar',
    pluralLabel: 'lugares',
    toDb: toDbPlace,
    format: formatPlace,
  },
  objects: {
    table: 'objects',
    singularLabel: 'objeto',
    pluralLabel: 'objetos',
    toDb: toDbObject,
    format: formatObject,
  },
};

function getConfig(resourceType) {
  if (!resourceType || !Object.prototype.hasOwnProperty.call(RESOURCE_CONFIG, resourceType)) {
    return null;
  }
  return RESOURCE_CONFIG[resourceType];
}

function getSupabaseAdminSafe() {
  try {
    return { client: getSupabaseAdmin(), error: null };
  } catch (err) {
    return { client: null, error: err?.message || 'Configuración de servidor no disponible.' };
  }
}

async function ensureProfileForUser(supabaseAdmin, user) {
  const { data: existingProfile, error: selectErr } = await supabaseAdmin
    .from('profiles')
    .select('id')
    .eq('id', user.id)
    .maybeSingle();

  if (selectErr) {
    return { ok: false, error: selectErr.message || 'No se pudo verificar el perfil del usuario.' };
  }

  if (existingProfile?.id) {
    return { ok: true, error: null };
  }

  const meta = user.user_metadata || {};
  const baseUsername =
    (
      meta.username ||
      (user.email ? user.email.split('@')[0] : '') ||
      `usuario_${user.id.slice(0, 6)}`
    ).trim() || `usuario_${user.id.slice(0, 6)}`;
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

  let { error: insertErr } = await supabaseAdmin
    .from('profiles')
    .upsert(buildPayload(baseUsername), { onConflict: 'id', ignoreDuplicates: true });

  if (insertErr && (insertErr.code === '23505' || insertErr.message?.toLowerCase().includes('username'))) {
    const retryRes = await supabaseAdmin
      .from('profiles')
      .upsert(buildPayload(`${baseUsername}_${user.id.slice(0, 4)}`), {
        onConflict: 'id',
        ignoreDuplicates: true,
      });
    insertErr = retryRes.error;
  }

  if (insertErr) {
    return { ok: false, error: insertErr.message || 'No se pudo inicializar tu perfil.' };
  }

  return { ok: true, error: null };
}

async function verifyOptionalStoryOwnership(supabaseAdmin, storyId, userId) {
  if (!storyId) {
    return { ok: true, storyId: null };
  }
  if (!isUUID(storyId)) {
    return { ok: false, status: 400, error: 'El identificador de la historia vinculada es inválido.' };
  }

  const { data: story, error } = await supabaseAdmin
    .from('stories')
    .select('id, author_id')
    .eq('id', storyId)
    .maybeSingle();

  if (error) {
    return { ok: false, status: 500, error: 'No se pudo verificar la historia vinculada.' };
  }
  if (!story) {
    return { ok: false, status: 404, error: 'La historia vinculada no existe.' };
  }
  if (String(story.author_id) !== String(userId)) {
    return { ok: false, status: 403, error: 'No podés vincular recursos a historias de otro autor.' };
  }

  return { ok: true, storyId: story.id };
}

async function checkPlanLimitForCreate(supabaseAdmin, resourceKey, userId) {
  const workspaceAuthorIds = Array.from(new Set([userId, DUMMY_AUTHOR_ID]));

  const [subRes, countRowsRes] = await Promise.all([
    supabaseAdmin
      .from('user_subscriptions')
      .select('plan_tier, status')
      .eq('user_id', userId)
      .maybeSingle(),
    supabaseAdmin
      .from(resourceKey)
      .select('id')
      .in('author_id', workspaceAuthorIds),
  ]);

  if (subRes.error) {
    return { allowed: false, status: 500, error: 'No se pudo verificar el estado de tu plan.' };
  }
  if (countRowsRes.error) {
    return { allowed: false, status: 500, error: 'No se pudo verificar tu almacenamiento actual.' };
  }

  const isPremiumActive =
    subRes.data?.plan_tier === 'premium' && subRes.data?.status === 'active';
  const effectiveTier = isPremiumActive ? 'premium' : 'free';

  const { data: limitRow, error: limitErr } = await supabaseAdmin
    .from('subscription_plan_limits')
    .select('resource_limit')
    .eq('plan_tier', effectiveTier)
    .eq('resource_key', resourceKey)
    .maybeSingle();

  if (limitErr || typeof limitRow?.resource_limit !== 'number') {
    return { allowed: false, status: 500, error: 'No se pudieron consultar los límites del plan.' };
  }

  const currentCount = new Set((countRowsRes.data || []).map((r) => String(r.id))).size;
  if (currentCount >= limitRow.resource_limit) {
    return {
      allowed: false,
      status: 403,
      limitReached: true,
      error: `Alcanzaste el límite de ${limitRow.resource_limit} ${RESOURCE_CONFIG[resourceKey].pluralLabel} de tu plan.`,
    };
  }

  return { allowed: true };
}

export async function POST(req) {
  try {
    const { user, error: authError } = await getAuthenticatedUserFromRequest(req);
    if (!user) {
      return NextResponse.json({ error: authError || 'No autenticado.' }, { status: 401 });
    }

    if (String(user.id) === DUMMY_AUTHOR_ID) {
      return NextResponse.json(
        { error: 'La cuenta de ejemplos compartidos no puede crear recursos desde esta ruta.' },
        { status: 403 }
      );
    }

    const body = await req.json().catch(() => null);
    const config = getConfig(body?.resourceType);
    if (!config || !body?.item || typeof body.item !== 'object') {
      return NextResponse.json({ error: 'Solicitud inválida para crear recurso.' }, { status: 400 });
    }

    const { client: supabaseAdmin, error: adminErr } = getSupabaseAdminSafe();
    if (!supabaseAdmin) {
      return NextResponse.json({ error: adminErr }, { status: 503 });
    }

    const profileCheck = await ensureProfileForUser(supabaseAdmin, user);
    if (!profileCheck.ok) {
      return NextResponse.json(
        { error: `Tu perfil en la base de datos no está listo: ${profileCheck.error}` },
        { status: 500 }
      );
    }

    const storyCheck = await verifyOptionalStoryOwnership(
      supabaseAdmin,
      body.item.storyId || '',
      user.id
    );
    if (!storyCheck.ok) {
      return NextResponse.json({ error: storyCheck.error }, { status: storyCheck.status });
    }

    const limitCheck = await checkPlanLimitForCreate(supabaseAdmin, config.table, user.id);
    if (!limitCheck.allowed) {
      return NextResponse.json(
        {
          error: limitCheck.error,
          limitReached: Boolean(limitCheck.limitReached),
        },
        { status: limitCheck.status || 403 }
      );
    }

    // Force author_id strictly to authenticated user.id and let DB generate primary key
    const sanitizedInput = {
      ...body.item,
      id: undefined,
      authorId: user.id,
      storyId: storyCheck.storyId || '',
    };
    const dbPayload = config.toDb(sanitizedInput, user.id);
    delete dbPayload.id;
    dbPayload.author_id = user.id;
    dbPayload.story_id = storyCheck.storyId;

    const { data: created, error: insertErr } = await supabaseAdmin
      .from(config.table)
      .insert(dbPayload)
      .select()
      .single();

    if (insertErr || !created?.id) {
      const isLimitError =
        insertErr?.code === 'P0001' ||
        insertErr?.message?.toLowerCase().includes('límite') ||
        insertErr?.message?.toLowerCase().includes('limit');

      if (isLimitError) {
        return NextResponse.json(
          {
            error: `Límite de ${config.pluralLabel} alcanzado en la base de datos.`,
            limitReached: true,
          },
          { status: 403 }
        );
      }

      return NextResponse.json(
        { error: insertErr?.message || `No se pudo guardar el ${config.singularLabel} en Supabase.` },
        { status: 500 }
      );
    }

    return NextResponse.json({ item: config.format(created) }, { status: 201 });
  } catch (err) {
    console.error('Error in POST /api/resources:', err);
    return NextResponse.json(
      { error: err?.message || 'Error inesperado al crear el recurso.' },
      { status: 500 }
    );
  }
}

export async function PATCH(req) {
  try {
    const { user, error: authError } = await getAuthenticatedUserFromRequest(req);
    if (!user) {
      return NextResponse.json({ error: authError || 'No autenticado.' }, { status: 401 });
    }

    const body = await req.json().catch(() => null);
    const config = getConfig(body?.resourceType);
    if (!config) {
      return NextResponse.json({ error: 'Tipo de recurso inválido.' }, { status: 400 });
    }

    const { client: supabaseAdmin, error: adminErr } = getSupabaseAdminSafe();
    if (!supabaseAdmin) {
      return NextResponse.json({ error: adminErr }, { status: 503 });
    }

    // Special action: detach story_id = null on owned items when deleting a story
    if (body?.action === 'detach_story') {
      const storyId = body?.storyId;
      if (!isUUID(storyId)) {
        return NextResponse.json({ error: 'Identificador de historia inválido.' }, { status: 400 });
      }

      const { error: detachErr } = await supabaseAdmin
        .from(config.table)
        .update({ story_id: null, updated_at: new Date().toISOString() })
        .eq('story_id', storyId)
        .eq('author_id', user.id);

      if (detachErr) {
        return NextResponse.json(
          { error: detachErr.message || 'No se pudieron desvincular los recursos asociados.' },
          { status: 500 }
        );
      }
      return NextResponse.json({ success: true });
    }

    const item = body?.item;
    if (!item || !isUUID(item.id)) {
      return NextResponse.json({ error: 'Identificador de recurso inválido.' }, { status: 400 });
    }

    const { data: existing, error: fetchErr } = await supabaseAdmin
      .from(config.table)
      .select('id, author_id')
      .eq('id', item.id)
      .maybeSingle();

    if (fetchErr) {
      return NextResponse.json(
        { error: `No se pudo verificar el ${config.singularLabel} en Supabase.` },
        { status: 500 }
      );
    }
    if (!existing) {
      return NextResponse.json(
        { error: `No se encontró el ${config.singularLabel} a actualizar.` },
        { status: 404 }
      );
    }
    if (
      String(existing.author_id) === DUMMY_AUTHOR_ID ||
      String(existing.author_id) !== String(user.id)
    ) {
      return NextResponse.json(
        { error: `No tenés permiso para modificar este ${config.singularLabel}.` },
        { status: 403 }
      );
    }

    const storyCheck = await verifyOptionalStoryOwnership(
      supabaseAdmin,
      item.storyId || '',
      user.id
    );
    if (!storyCheck.ok) {
      return NextResponse.json({ error: storyCheck.error }, { status: storyCheck.status });
    }

    const dbPayload = config.toDb({ ...item, authorId: user.id, storyId: storyCheck.storyId || '' }, user.id);
    delete dbPayload.id;
    dbPayload.author_id = user.id;
    dbPayload.story_id = storyCheck.storyId;

    const { data: updated, error: updateErr } = await supabaseAdmin
      .from(config.table)
      .update(dbPayload)
      .eq('id', item.id)
      .eq('author_id', user.id)
      .select()
      .single();

    if (updateErr || !updated) {
      return NextResponse.json(
        { error: updateErr?.message || `No se pudo actualizar el ${config.singularLabel} en Supabase.` },
        { status: 500 }
      );
    }

    return NextResponse.json({ item: config.format(updated) });
  } catch (err) {
    console.error('Error in PATCH /api/resources:', err);
    return NextResponse.json(
      { error: err?.message || 'Error inesperado al actualizar el recurso.' },
      { status: 500 }
    );
  }
}

export async function DELETE(req) {
  try {
    const { user, error: authError } = await getAuthenticatedUserFromRequest(req);
    if (!user) {
      return NextResponse.json({ error: authError || 'No autenticado.' }, { status: 401 });
    }

    const body = await req.json().catch(() => null);
    const config = getConfig(body?.resourceType);
    const id = body?.id;

    if (!config || !isUUID(id)) {
      return NextResponse.json({ error: 'Solicitud inválida para eliminar recurso.' }, { status: 400 });
    }

    const { client: supabaseAdmin, error: adminErr } = getSupabaseAdminSafe();
    if (!supabaseAdmin) {
      return NextResponse.json({ error: adminErr }, { status: 503 });
    }

    const { data: existing, error: fetchErr } = await supabaseAdmin
      .from(config.table)
      .select('id, author_id')
      .eq('id', id)
      .maybeSingle();

    if (fetchErr) {
      return NextResponse.json(
        { error: `No se pudo verificar el ${config.singularLabel} en Supabase.` },
        { status: 500 }
      );
    }
    if (!existing) {
      return NextResponse.json(
        { error: `No se encontró el ${config.singularLabel} a eliminar.` },
        { status: 404 }
      );
    }
    if (
      String(existing.author_id) === DUMMY_AUTHOR_ID ||
      String(existing.author_id) !== String(user.id)
    ) {
      return NextResponse.json(
        { error: `No tenés permiso para eliminar este ${config.singularLabel}.` },
        { status: 403 }
      );
    }

    const { data: deletedRows, error: delErr } = await supabaseAdmin
      .from(config.table)
      .delete()
      .eq('id', id)
      .eq('author_id', user.id)
      .select('id');

    if (delErr) {
      return NextResponse.json(
        { error: delErr.message || `No se pudo eliminar el ${config.singularLabel} en Supabase.` },
        { status: 500 }
      );
    }

    if (!deletedRows || deletedRows.length === 0) {
      return NextResponse.json(
        { error: `No se pudo confirmar la eliminación del ${config.singularLabel} en Supabase.` },
        { status: 500 }
      );
    }

    return NextResponse.json({ success: true, deletedId: id });
  } catch (err) {
    console.error('Error in DELETE /api/resources:', err);
    return NextResponse.json(
      { error: err?.message || 'Error inesperado al eliminar el recurso.' },
      { status: 500 }
    );
  }
}
