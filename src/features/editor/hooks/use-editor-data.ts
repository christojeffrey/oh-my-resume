import { diff_match_patch } from "diff-match-patch";
import { useAtom, useAtomValue } from "jotai";
import { useEffect } from "react";
import { useResume } from "@/hooks/use-resume";
import { baseSnapshotAtom, resumeAtom, syncStatusAtom } from "../stores/resume-data";

const dmp = new diff_match_patch();

function mergeText(base: string, local: string, remote: string): string {
  if (local === remote) return local;
  if (local === base) return remote;
  if (remote === base) return local;

  const diffs = dmp.diff_main(base, remote);
  const patches = dmp.patch_make(base, diffs);
  const [merged] = dmp.patch_apply(patches, local);
  return merged;
}

export function useEditorData(id?: string) {
  const [editorData, setEditorData] = useAtom(resumeAtom);
  const [baseSnapshot, setBaseSnapshot] = useAtom(baseSnapshotAtom);
  const syncStatus = useAtomValue(syncStatusAtom);
  const { resume, isLoading } = useResume(id);

  useEffect(() => {
    if (isLoading || !resume) return;

    setEditorData((prev) => {
      const isCurrentlyLoaded = prev.loaded && String(prev.resumeId) === String(resume.id);

      const isIdentical =
        prev.resumeName === resume.name &&
        prev.markdown === resume.markdown &&
        prev.customCss === resume.customCss &&
        JSON.stringify(prev.configuration) === JSON.stringify(resume.configuration);

      if (isCurrentlyLoaded && isIdentical) {
        return prev;
      }

      if (isCurrentlyLoaded && (syncStatus === "unsaved" || syncStatus === "saving")) {
        // Server has new content and we have local unsaved changes — true conflict.
        // Check if server actually changed relative to our base (not just our own bounce-back).
        const serverChangedFromBase =
          resume.markdown !== baseSnapshot.markdown ||
          resume.customCss !== baseSnapshot.customCss;

        if (!serverChangedFromBase) {
          // Server matches what we started from — no real conflict, just our own pending save.
          return prev;
        }

        // 3-way merge: base (what we loaded) + local (what we typed) + remote (what server has)
        const mergedMarkdown = mergeText(baseSnapshot.markdown, prev.markdown, resume.markdown);
        const mergedCss = mergeText(baseSnapshot.customCss, prev.customCss, resume.customCss);

        return {
          ...prev,
          markdown: mergedMarkdown,
          customCss: mergedCss,
          // Take remote configuration — scalar fields don't merge meaningfully
          configuration: resume.configuration,
        };
      }

      // No local changes — accept server state normally and advance the base snapshot.
      setBaseSnapshot({ markdown: resume.markdown, customCss: resume.customCss });

      return {
        markdown: resume.markdown,
        customCss: resume.customCss,
        resumeId: resume.id,
        resumeName: resume.name,
        configuration: resume.configuration,
        loaded: true,
      };
    }, true);
  }, [resume, isLoading, setEditorData, syncStatus, baseSnapshot, setBaseSnapshot]);

  return { editorData, isLoading };
}
