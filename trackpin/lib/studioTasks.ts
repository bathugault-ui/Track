"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { supabase } from "@/lib/supabase";

/** Tâche ajoutée à la main par le studio (« Appeler Lucas », « Envoyer la facture »…). */
export interface StudioTodo {
  id: string;
  title: string;
  project_id: string | null;
  created_at: string;
}

/** Clé d'une tâche automatique masquée : elle revient si son libellé change (nouvelle note, nouveau message…). */
export const hiddenTaskKey = (task: { id: string; title: string }) => `${task.id}|${task.title}`.slice(0, 300);

interface Store {
  todos: StudioTodo[];
  hidden: string[];
}

const localKey = (owner: string) => `wave-tasks:${owner}`;

function readLocal(owner: string): Store {
  try {
    const raw = localStorage.getItem(localKey(owner));
    if (raw) {
      const v = JSON.parse(raw) as Partial<Store>;
      return { todos: Array.isArray(v.todos) ? v.todos : [], hidden: Array.isArray(v.hidden) ? v.hidden : [] };
    }
  } catch {
    /* stockage indisponible */
  }
  return { todos: [], hidden: [] };
}

function writeLocal(owner: string, s: Store) {
  try {
    localStorage.setItem(localKey(owner), JSON.stringify(s));
  } catch {
    /* stockage plein ou bloqué */
  }
}

const newId = () =>
  typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : `local-${Date.now()}-${Math.random().toString(36).slice(2)}`;

/**
 * « À faire » personnalisé du studio. En ligne : tables studio_todos / studio_hidden_tasks (synchronisé
 * entre téléphone et ordinateur). Sans base (démo) ou si la table n'existe pas encore : sur cet appareil.
 */
export function useStudioTasks(userId: string | null) {
  const owner = userId || "demo";
  const [store, setStore] = useState<Store>({ todos: [], hidden: [] });
  const remoteRef = useRef(false);

  useEffect(() => {
    let cancelled = false;
    remoteRef.current = false;
    const local = readLocal(owner);
    setStore(local);
    if (!userId || !supabase) return;
    (async () => {
      const [todos, hidden] = await Promise.all([
        supabase!.from("studio_todos").select("id, title, project_id, created_at").order("created_at", { ascending: true }),
        supabase!.from("studio_hidden_tasks").select("task_key"),
      ]);
      if (cancelled || todos.error || hidden.error) return; // table absente : on reste sur l'appareil
      remoteRef.current = true;
      setStore({
        todos: (todos.data || []) as StudioTodo[],
        hidden: (hidden.data || []).map((r) => String(r.task_key)),
      });
    })();
    return () => {
      cancelled = true;
    };
  }, [owner, userId]);

  const commit = useCallback(
    (next: (s: Store) => Store) => {
      setStore((prev) => {
        const s = next(prev);
        if (!remoteRef.current) writeLocal(owner, s);
        return s;
      });
    },
    [owner]
  );

  const addTodo = useCallback(
    async (title: string, projectId: string | null) => {
      const clean = title.trim().slice(0, 200);
      if (!clean) return;
      if (remoteRef.current && supabase) {
        const { data, error } = await supabase
          .from("studio_todos")
          .insert({ title: clean, project_id: projectId })
          .select("id, title, project_id, created_at")
          .single();
        if (error || !data) throw new Error("Ajout impossible. Réessayez.");
        commit((s) => ({ ...s, todos: [...s.todos, data as StudioTodo] }));
        return;
      }
      commit((s) => ({ ...s, todos: [...s.todos, { id: newId(), title: clean, project_id: projectId, created_at: new Date().toISOString() }] }));
    },
    [commit]
  );

  const updateTodo = useCallback(
    async (id: string, changes: { title?: string; project_id?: string | null }) => {
      const patch = { ...changes, ...(changes.title !== undefined ? { title: changes.title.trim().slice(0, 200) } : {}) };
      if (patch.title === "") throw new Error("Le texte ne peut pas être vide.");
      if (remoteRef.current && supabase) {
        const { error } = await supabase.from("studio_todos").update(patch).eq("id", id);
        if (error) throw new Error("Modification impossible. Réessayez.");
      }
      commit((s) => ({ ...s, todos: s.todos.map((t) => (t.id === id ? { ...t, ...patch } : t)) }));
    },
    [commit]
  );

  const removeTodo = useCallback(
    async (id: string) => {
      if (remoteRef.current && supabase) {
        const { error } = await supabase.from("studio_todos").delete().eq("id", id);
        if (error) throw new Error("Suppression impossible. Réessayez.");
      }
      commit((s) => ({ ...s, todos: s.todos.filter((t) => t.id !== id) }));
    },
    [commit]
  );

  const hideTask = useCallback(
    async (key: string) => {
      if (remoteRef.current && supabase) {
        const { error } = await supabase.from("studio_hidden_tasks").upsert({ task_key: key }, { onConflict: "user_id,task_key", ignoreDuplicates: true });
        if (error) throw new Error("Impossible de masquer. Réessayez.");
      }
      commit((s) => ({ ...s, hidden: s.hidden.includes(key) ? s.hidden : [...s.hidden, key] }));
    },
    [commit]
  );

  const showAll = useCallback(
    async (keys: string[]) => {
      if (keys.length === 0) return;
      if (remoteRef.current && supabase) {
        const { error } = await supabase.from("studio_hidden_tasks").delete().in("task_key", keys);
        if (error) throw new Error("Impossible de réafficher. Réessayez.");
      }
      commit((s) => ({ ...s, hidden: s.hidden.filter((k) => !keys.includes(k)) }));
    },
    [commit]
  );

  /** Projet supprimé : ses tâches partent aussi (la base le fait en cascade). */
  const forgetProject = useCallback(
    (projectId: string) => commit((s) => ({ ...s, todos: s.todos.filter((t) => t.project_id !== projectId) })),
    [commit]
  );

  return { todos: store.todos, hidden: store.hidden, addTodo, updateTodo, removeTodo, hideTask, showAll, forgetProject };
}
