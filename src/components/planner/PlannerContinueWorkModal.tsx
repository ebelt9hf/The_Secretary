import React, { useEffect, useState } from 'react';
import { useI18n } from '../../bridge/useI18n';
import { notifyToast } from '../../hooks/useSecretaryUI';
import type { PlannerContinueWorkPayload } from '../../types/secretary';
import { DialogButton } from '../ui/ConfirmModal';
import { CloseIcon } from '../ui/Icons';

const DURATION_PRESETS = [15, 30, 45, 60, 90, 120, 180] as const;

function timeToMinutesLocal(timeStr: string): number {
  const parts = String(timeStr || '').split(':');
  if (parts.length !== 2) return Number.NaN;
  const h = parseInt(parts[0], 10);
  const m = parseInt(parts[1], 10);
  if (!Number.isFinite(h) || !Number.isFinite(m)) return Number.NaN;
  return h * 60 + m;
}

function minutesToTimeLocal(totalMins: number): string {
  const clamped = Math.max(0, Math.min(24 * 60 - 1, Math.round(totalMins)));
  const h = Math.floor(clamped / 60);
  const m = clamped % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

function calcDurationMins(startTime: string, endTime: string): number {
  const s = timeToMinutesLocal(startTime);
  const e = timeToMinutesLocal(endTime);
  if (!Number.isFinite(s) || !Number.isFinite(e)) return 0;
  return e - s;
}

interface PlannerContinueWorkModalProps {
  payload: PlannerContinueWorkPayload & { requestId: number };
  onClose: () => void;
}

/**
 * React modal for scheduling a follow-up session linked to an existing planner block.
 */
export function PlannerContinueWorkModal({
  payload,
  onClose,
}: PlannerContinueWorkModalProps): React.ReactElement {
  const { t } = useI18n();
  const initialDur = calcDurationMins(payload.initialStartTime, payload.initialEndTime);
  const initialDurOption = (DURATION_PRESETS as readonly number[]).includes(initialDur)
    ? String(initialDur)
    : 'custom';

  const [title, setTitle] = useState<string>(payload.initialTitle);
  const [date, setDate] = useState<string>(payload.initialDate);
  const [startTime, setStartTime] = useState<string>(payload.initialStartTime);
  const [duration, setDuration] = useState<string>(initialDurOption);
  const [endTime, setEndTime] = useState<string>(() => {
    if (initialDurOption !== 'custom') {
      const s = timeToMinutesLocal(payload.initialStartTime);
      if (Number.isFinite(s)) {
        return minutesToTimeLocal(s + parseInt(initialDurOption, 10));
      }
    }
    return payload.initialEndTime;
  });
  const [linkSameNote, setLinkSameNote] = useState<boolean>(payload.hasSourceNote);
  const [isSaving, setIsSaving] = useState<boolean>(false);

  useEffect(() => {
    const dur = calcDurationMins(payload.initialStartTime, payload.initialEndTime);
    const durOpt = (DURATION_PRESETS as readonly number[]).includes(dur) ? String(dur) : 'custom';
    setTitle(payload.initialTitle);
    setDate(payload.initialDate);
    setStartTime(payload.initialStartTime);
    setDuration(durOpt);
    if (durOpt !== 'custom') {
      const s = timeToMinutesLocal(payload.initialStartTime);
      setEndTime(Number.isFinite(s) ? minutesToTimeLocal(s + parseInt(durOpt, 10)) : payload.initialEndTime);
    } else {
      setEndTime(payload.initialEndTime);
    }
    setLinkSameNote(payload.hasSourceNote);
    setIsSaving(false);
  }, [payload]);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onClose();
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  const handleStartTimeChange = (nextStart: string): void => {
    setStartTime(nextStart);
    if (duration !== 'custom') {
      const s = timeToMinutesLocal(nextStart);
      if (Number.isFinite(s)) {
        setEndTime(minutesToTimeLocal(s + parseInt(duration, 10)));
      }
    } else {
      const nextDur = calcDurationMins(nextStart, endTime);
      setDuration(
        (DURATION_PRESETS as readonly number[]).includes(nextDur) ? String(nextDur) : 'custom',
      );
    }
  };

  const handleDurationChange = (nextDuration: string): void => {
    setDuration(nextDuration);
    if (nextDuration !== 'custom') {
      const s = timeToMinutesLocal(startTime);
      if (Number.isFinite(s)) {
        setEndTime(minutesToTimeLocal(s + parseInt(nextDuration, 10)));
      }
    }
  };

  const handleEndTimeChange = (nextEnd: string): void => {
    setEndTime(nextEnd);
    const nextDur = calcDurationMins(startTime, nextEnd);
    setDuration(
      (DURATION_PRESETS as readonly number[]).includes(nextDur) ? String(nextDur) : 'custom',
    );
  };

  const handleSave = async (): Promise<void> => {
    if (isSaving) return;
    if (!date || !startTime || !endTime) {
      notifyToast(
        t('planner.fillDateTimeError', 'Please fill in Date, Start Time and End Time.'),
        true,
      );
      return;
    }
    if (calcDurationMins(startTime, endTime) <= 0) {
      notifyToast(
        t('planner.endAfterStartError', 'End Time must be after Start Time.'),
        true,
      );
      return;
    }

    setIsSaving(true);
    try {
      const ok = await payload.onSave({
        title: title.trim() || payload.initialTitle,
        date,
        startTime,
        endTime,
        linkSameNote: payload.hasSourceNote ? linkSameNote : false,
      });
      if (ok !== false) {
        onClose();
      } else {
        setIsSaving(false);
      }
    } catch (err) {
      notifyToast((err as Error)?.message || String(err), true);
      setIsSaving(false);
    }
  };

  return (
    <div
      id="planner-dynamic-modal"
      className="modal-overlay active"
      data-react-planner-continue-work="true"
      style={{ zIndex: payload.zIndex ?? 2100 }}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        className="modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="cw-modal-title"
        style={{ maxHeight: '90vh', overflowY: 'auto' }}
        onClick={(event) => event.stopPropagation()}
      >
        <button
          type="button"
          className="planner-modal-close-btn"
          title={t('common.closeTooltip', 'Close dialog')}
          aria-label={t('common.closeTooltip', 'Close dialog')}
          onClick={onClose}
        >
          <CloseIcon size={14} />
        </button>

        <h2 id="cw-modal-title">{t('planner.continueWorkTitle', 'Add follow-up session')}</h2>

        <div className="form-field">
          <label htmlFor="cw-title">{t('planner.title', 'Title')}</label>
          <input
            type="text"
            id="cw-title"
            name="cw-title"
            value={title}
            title={t('planner.titleTooltip', 'Enter title for this scheduled block')}
            onChange={(event) => setTitle(event.target.value)}
          />
        </div>

        <div className="form-field">
          <label htmlFor="cw-date">{t('planner.date', 'Date')}</label>
          <input
            type="date"
            id="cw-date"
            name="cw-date"
            value={date}
            title={t('planner.dateTooltip', 'Select the date for this block')}
            onChange={(event) => setDate(event.target.value)}
          />
        </div>

        <div style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap' }}>
          <div className="form-field" style={{ flex: 1, minWidth: '90px' }}>
            <label htmlFor="cw-start-time">{t('planner.startTime', 'Start Time')}</label>
            <input
              type="time"
              id="cw-start-time"
              name="cw-start-time"
              value={startTime}
              title={t('planner.startTimeTooltip', 'Set the start time for this block')}
              onChange={(event) => handleStartTimeChange(event.target.value)}
            />
          </div>

          <div className="form-field" style={{ flex: 1, minWidth: '80px' }}>
            <label htmlFor="cw-duration">{t('common.duration', 'Duration')}</label>
            <select
              id="cw-duration"
              name="cw-duration"
              value={duration}
              title={t('planner.durationTooltip', 'Select duration for this block')}
              onChange={(event) => handleDurationChange(event.target.value)}
            >
              <option value="15">{t('planner.duration15m', '15 min')}</option>
              <option value="30">{t('planner.duration30m', '30 min')}</option>
              <option value="45">{t('planner.duration45m', '45 min')}</option>
              <option value="60">{t('planner.duration1h', '1 h')}</option>
              <option value="90">{t('planner.duration1h30m', '1 h 30')}</option>
              <option value="120">{t('planner.duration2h', '2 h')}</option>
              <option value="180">{t('planner.duration3h', '3 h')}</option>
              <option value="custom">{t('planner.customEndTime', 'Custom end time')}</option>
            </select>
          </div>

          <div
            className="form-field"
            id="cw-end-time-field"
            style={{
              flex: 1,
              minWidth: '90px',
              display: duration === 'custom' ? '' : 'none',
            }}
          >
            <label htmlFor="cw-end-time">{t('planner.endTime', 'End Time')}</label>
            <input
              type="time"
              id="cw-end-time"
              name="cw-end-time"
              value={endTime}
              title={t('planner.endTimeTooltip', 'Set the end time for this block')}
              onChange={(event) => handleEndTimeChange(event.target.value)}
            />
          </div>
        </div>

        {payload.hasSourceNote ? (
          <label
            htmlFor="cw-link-note"
            title={t(
              'planner.linkSameNoteTooltip',
              'Keep the follow-up session linked to the same note',
            )}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '0.5rem',
              fontSize: '0.8rem',
              cursor: 'pointer',
              marginTop: '0.6rem',
            }}
          >
            <input
              type="checkbox"
              id="cw-link-note"
              name="cw-link-note"
              checked={linkSameNote}
              onChange={(event) => setLinkSameNote(event.target.checked)}
            />
            <span>{t('planner.linkSameNote', 'Link to same note')}</span>
          </label>
        ) : null}

        <div className="modal-actions">
          <DialogButton
            variant="secondary"
            labelKey="editor.cancel"
            label="Cancel"
            tooltipKey="editor.cancelTooltip"
            tooltip="Close menu"
            onClick={onClose}
          />
          <button
            type="button"
            className="btn btn-save"
            disabled={isSaving}
            title={t('planner.saveModalTooltip', 'Save block changes')}
            onClick={() => {
              void handleSave();
            }}
          >
            {t('todo.save', 'Save')}
          </button>
        </div>
      </div>
    </div>
  );
}
