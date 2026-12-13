import React, { useCallback, useEffect } from 'react';
import { Modal } from './ui/Modal';
import { TrashIcon } from './ui/Icons';
import { ModalHeader } from './ui/ModalPrimitives';
import { useOverlayLifecycle } from '../hooks/useOverlayLifecycle';
import { useI18n } from '../bridge/useI18n';
import {
  closeTrashBin,
  openTrashBin,
  setTrashBinItems,
  setTrashBinLoading,
  useTrashBinState,
} from '../store/trashBinStore';

async function loadTrashItems(): Promise<void> {
  if (typeof window === 'undefined' || !window.StorageAPI?.listTrash) {
    setTrashBinItems([]);
    return;
  }
  setTrashBinLoading(true);
  try {
    const list = await window.StorageAPI.listTrash();
    setTrashBinItems(Array.isArray(list) ? list : []);
  } catch (err) {
    console.warn('Failed to load trash bin items:', err);
    setTrashBinItems([]);
  }
}

/**
 * React Trash Bin Modal portaled into #modal-trash-bin.
 * Registers `window.__secretaryTrashBinBridge` so `openTrashBinModal()` and
 * `renderTrashBinList()` seamlessly drive the React modal.
 */
export function TrashBinModal(): React.ReactElement {
  const { isOpen, items, loading, refreshTick } = useTrashBinState();
  const { t } = useI18n();

  const handleClose = useCallback(() => {
    closeTrashBin();
  }, []);

  useEffect(() => {
    window.__secretaryTrashBinBridge = {
      openModal: async () => {
        openTrashBin();
        await loadTrashItems();
      },
      refreshList: async () => {
        await loadTrashItems();
      },
      closeModal: handleClose,
    };

    return () => {
      delete window.__secretaryTrashBinBridge;
    };
  }, [handleClose]);

  useEffect(() => {
    if (!isOpen) return;
    let isCancelled = false;

    const fetchItems = async () => {
      if (typeof window === 'undefined' || !window.StorageAPI?.listTrash) {
        if (!isCancelled) setTrashBinItems([]);
        return;
      }
      setTrashBinLoading(true);
      try {
        const list = await window.StorageAPI.listTrash();
        if (!isCancelled) {
          setTrashBinItems(Array.isArray(list) ? list : []);
        }
      } catch (err) {
        console.warn('Failed to load trash bin items:', err);
        if (!isCancelled) setTrashBinItems([]);
      }
    };

    void fetchItems();
    return () => {
      isCancelled = true;
    };
  }, [isOpen, refreshTick]);

  useOverlayLifecycle('modal-trash-bin', isOpen, handleClose);

  const handleRestore = async (filename: string) => {
    if (typeof window !== 'undefined' && typeof window.restoreNoteFromTrashUI === 'function') {
      await window.restoreNoteFromTrashUI(filename);
    }
  };

  const handlePermanentDelete = async (filename: string) => {
    if (typeof window !== 'undefined' && typeof window.permanentDeleteTrashUI === 'function') {
      await window.permanentDeleteTrashUI(filename);
    }
  };

  const handleEmptyTrash = async () => {
    if (typeof window !== 'undefined' && typeof window.emptyTrashFromUI === 'function') {
      await window.emptyTrashFromUI();
    }
  };

  return (
    <Modal
      slotId="modal-trash-bin"
      isOpen={isOpen}
      onClose={handleClose}
      size="lg"
      dataAttrs={{ 'data-react-trash-bin': 'true' }}
      style={{ maxHeight: '80vh', display: 'flex', flexDirection: 'column' }}
    >
      <ModalHeader
        plainIcon
        alignCenter
        style={{
          borderBottom: '1px solid var(--card-border)',
          paddingBottom: '10px',
          marginBottom: '12px',
        }}
        icon={<TrashIcon className="app-icon" size={20} />}
        title={t('trash.modalTitle', 'Trash Bin')}
        onClose={handleClose}
        closeTitle={t('common.closeTooltip', 'Close dialog')}
      />

      <div
        id="trash-bin-empty-hint"
        style={{
          display: !loading && items.length === 0 ? 'block' : 'none',
          padding: '2rem',
          textAlign: 'center',
          color: 'var(--text-muted)',
        }}
      >
        {t('trash.empty', 'Your trash bin is empty.')}
      </div>

      <div
        id="trash-bin-list"
        style={{
          flex: 1,
          overflowY: 'auto',
          display: 'flex',
          flexDirection: 'column',
          gap: '8px',
          marginBottom: '12px',
          minHeight: '120px',
        }}
      >
        {loading && items.length === 0 ? (
          <div style={{ padding: '1.5rem', textAlign: 'center', color: 'var(--text-muted)' }}>
            {t('common.loading', 'Loading...')}
          </div>
        ) : (
          items.map((item) => {
            const dateStr = item.deletedAt ? new Date(item.deletedAt).toLocaleDateString() : '';
            return (
              <div
                key={item.filename}
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  padding: '8px 12px',
                  borderRadius: '6px',
                  background: 'var(--card-bg-alt)',
                  border: '1px solid var(--card-border)',
                }}
              >
                <div
                  style={{
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '2px',
                    overflow: 'hidden',
                  }}
                >
                  <span
                    style={{
                      fontWeight: 600,
                      fontSize: '0.9rem',
                      color: 'var(--text)',
                    }}
                  >
                    {item.title || item.filename}
                  </span>
                  <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                    {`${t('trash.deletedOn', 'Deleted')}: ${dateStr} • ${item.originalPath || item.filename}`}
                  </span>
                </div>
                <div style={{ display: 'flex', gap: '6px', flexShrink: 0 }}>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    title={t('trash.restoreTooltip', 'Restore this note to your workspace')}
                    onClick={() => void handleRestore(item.filename)}
                  >
                    {t('trash.restore', 'Restore')}
                  </button>
                  <button
                    type="button"
                    className="btn btn-danger btn-sm"
                    title={t('trash.deletePermanentTooltip', 'Permanently delete this note')}
                    onClick={() => void handlePermanentDelete(item.filename)}
                  >
                    {t('trash.deletePermanent', 'Delete')}
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>

      <div
        className="modal-actions"
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          borderTop: '1px solid var(--card-border)',
          paddingTop: '10px',
        }}
      >
        <button
          type="button"
          className="btn btn-danger"
          id="btn-empty-trash"
          style={{ display: items.length > 0 ? '' : 'none' }}
          title={t('trash.emptyTrashTooltip', 'Permanently delete all notes in trash')}
          onClick={() => void handleEmptyTrash()}
        >
          {t('trash.emptyTrash', 'Empty Trash')}
        </button>
        <button
          type="button"
          className="btn"
          title={t('common.closeTooltip', 'Close dialog')}
          onClick={handleClose}
        >
          {t('common.close', 'Close')}
        </button>
      </div>
    </Modal>
  );
}
