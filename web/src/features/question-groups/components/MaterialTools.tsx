import { useState, type ReactNode } from "react";
import type { Editor } from "@tiptap/react";
import { ImagePlus, Music2 } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import type { MediaAsset, MediaKind } from "@/features/media/api";
import { materialTransaction } from "../materialTransaction";
import { MaterialAssetDialog } from "./MaterialAssetDialog";

/**
 * MaterialTools is a material editor's row of insert buttons, one for each
 * of `kinds`: an image or a recording at the caret, through
 * `MaterialAssetDialog`. `lead` is drawn before them, where the host puts a
 * command of its own.
 */
export function MaterialTools({
  editor,
  kinds,
  onAsset,
  lead,
}: Readonly<{
  editor: Editor;
  kinds: readonly MediaKind[];
  onAsset: (asset: MediaAsset) => void;
  lead?: ReactNode;
}>) {
  const { t } = useTranslation();
  const [assetKind, setAssetKind] = useState<Exclude<MediaKind, "video"> | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [snapshot, setSnapshot] = useState(() => ({
    doc: editor.state.doc,
    selection: editor.state.selection.getBookmark(),
  }));

  function remember() {
    setError(null);
    setSnapshot({
      doc: editor.state.doc,
      selection: editor.state.selection.getBookmark(),
    });
  }
  function unchanged() {
    if (editor.isDestroyed || !editor.state.doc.eq(snapshot.doc)) {
      setError(t("groups.selectionChanged"));
      return false;
    }
    return true;
  }
  function insert(asset: MediaAsset, label: string) {
    if (!unchanged()) return;
    const transaction = materialTransaction(
      editor.state,
      snapshot.selection,
      asset,
      label,
    );
    if (!transaction) {
      setError(t("contentEditor.editBlocked"));
      return;
    }
    editor.view.dispatch(transaction);
    editor.view.focus();
    onAsset(asset);
    setAssetKind(null);
  }

  return (
    <>
      <div
        role="group"
        aria-label={t("groups.materialTools")}
        className="flex flex-wrap items-center gap-1 border-b p-2"
      >
        {lead}
        {kinds.includes("image") && (
          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              remember();
              setAssetKind("image");
            }}
          >
            <ImagePlus aria-hidden="true" />
            {t("groups.image")}
          </Button>
        )}
        {kinds.includes("audio") && (
          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              remember();
              setAssetKind("audio");
            }}
          >
            <Music2 aria-hidden="true" />
            {t("groups.audio")}
          </Button>
        )}
      </div>
      {error ? (
        <p role="alert" className="px-3 py-2 text-sm">
          {error}
        </p>
      ) : null}
      {assetKind ? (
        <MaterialAssetDialog
          kind={assetKind}
          insertError={error}
          onClose={() => setAssetKind(null)}
          onInsert={insert}
        />
      ) : null}
    </>
  );
}
