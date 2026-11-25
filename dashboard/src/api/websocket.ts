import { useEffect, useRef, useState, useCallback } from 'react';
import { useCampaignStore, persistSessionToLocalStorage } from '../store/campaignStore';
import type { ParsedEvent } from '../types/telemetry';
import type { ReasoningEntry } from '../types/reasoning';
import type { IterationRecord } from '../store/campaignStore';

interface WebSocketMessage {
  type: 'initial_sync' | 'step_reset' | 'step_update' | 'reasoning' | 'security_event' | 'iteration_complete' | 'campaign_status' | 'env_info' | 'campaign_action_response' | 'system_health' | 'pong' | 'steps_update' | 'score_update' | 'security_events';
  data: any;
}

const WS_URL = import.meta.env.VITE_WS_URL || 'ws://127.0.0.1:8000/ws/live';

/**
 * Custom hook to connect to AI-WATF Backend WebSocket.
 * Handles automatic reconnects and dispatches incoming updates to Zustand store.
 */
export function useAIWATFWebSocket() {
  const [isConnected, setIsConnected] = useState(false);
  const wsRef = useRef<WebSocket | null>(null);
  const reconnectTimeoutRef = useRef<number | null>(null);
  const connectRef = useRef<() => void>(() => {});

  const {
    updateStep,
    addReasoningEntry,
    addSecurityEvent,
    addIterationRecord,
    setCurrentScorecard,
    setCampaign,
  } = useCampaignStore();

  const handleMessage = useCallback((event: MessageEvent) => {
    try {
      const msg: WebSocketMessage = JSON.parse(event.data);

      // If user is actively in Mock / Inject Mode, do not overwrite mock state with idle live telemetry
      if (useCampaignStore.getState().isMockActive && msg.type !== 'campaign_action_response') {
        return;
      }

      switch (msg.type) {
        case 'initial_sync': {
          const { campaign, steps, score_history, current_scorecard, recent_events, reasoning_entries, env_info, system_health } = msg.data;
          if (system_health) {
            useCampaignStore.getState().setSystemHealth(system_health);
          }
          if (env_info) {
            useCampaignStore.getState().setEnvInfo(env_info);
          }
          if (campaign) {
            setCampaign(campaign);
            persistSessionToLocalStorage({ campaign });
          }
          if (steps && Array.isArray(steps)) {
            useCampaignStore.getState().setSteps(steps);
          }
          if (score_history && Array.isArray(score_history)) {
            useCampaignStore.setState({ scoreHistory: score_history });
            persistSessionToLocalStorage({ scoreHistory: score_history });
          }
          if (current_scorecard !== undefined) {
            setCurrentScorecard(current_scorecard);
            persistSessionToLocalStorage({ currentScorecard: current_scorecard });
          }
          if (recent_events && Array.isArray(recent_events)) {
            useCampaignStore.setState({ securityEvents: recent_events });
            persistSessionToLocalStorage({ securityEvents: recent_events });
          }
          if (reasoning_entries && Array.isArray(reasoning_entries)) {
            useCampaignStore.setState({ reasoningEntries: reasoning_entries });
            persistSessionToLocalStorage({ reasoningEntries: reasoning_entries });
          }
          break;
        }

        case 'step_reset': {
          useCampaignStore.getState().resetStepsForNewIteration();
          break;
        }

        case 'steps_update': {
          if (Array.isArray(msg.data)) {
            useCampaignStore.getState().setSteps(msg.data);
          }
          break;
        }

        case 'score_update': {
          if (msg.data) {
            const { scorecard, progression, score_history } = msg.data;
            if (scorecard !== undefined) {
              setCurrentScorecard(scorecard);
              persistSessionToLocalStorage({ currentScorecard: scorecard });
            }
            const history = progression || score_history;
            if (Array.isArray(history)) {
              useCampaignStore.setState({ scoreHistory: history });
              persistSessionToLocalStorage({ scoreHistory: history });
            }
          }
          break;
        }

        case 'security_events': {
          if (Array.isArray(msg.data)) {
            useCampaignStore.getState().setSecurityEvents(msg.data);
            persistSessionToLocalStorage({ securityEvents: msg.data });
          }
          break;
        }

        case 'campaign_status':
          setCampaign(msg.data);
          break;

        case 'env_info':
          useCampaignStore.getState().setEnvInfo(msg.data);
          break;

        case 'system_health':
          useCampaignStore.getState().setSystemHealth(msg.data);
          break;

        case 'step_update': {
          const { step_index, status, duration_ms, error, details, reset_steps } = msg.data;
          // Reset subsequent steps to clean PENDING whenever step 0 starts running or explicitly requested
          if ((step_index === 0 && status === 'RUNNING') || reset_steps) {
            useCampaignStore.getState().resetStepsForNewIteration();
          }
          updateStep(step_index, {
            status,
            duration_ms,
            error,
            details,
          });
          break;
        }

        case 'reasoning': {
          const entry: ReasoningEntry = msg.data;
          addReasoningEntry(entry);
          break;
        }

        case 'security_event': {
          const newEvent: ParsedEvent = msg.data;
          addSecurityEvent(newEvent);
          break;
        }

        case 'iteration_complete': {
          const record: IterationRecord = msg.data;
          addIterationRecord(record);
          setCurrentScorecard(record.scorecard);
          break;
        }

        case 'campaign_action_response':
          break;

        default:
          console.warn('Unknown WebSocket message type:', msg.type);
      }
    } catch (err) {
      console.error('Failed to parse WebSocket message:', err);
    }
  }, [updateStep, addReasoningEntry, addSecurityEvent, addIterationRecord, setCurrentScorecard, setCampaign]);

  const connect = useCallback(() => {
    if (wsRef.current && (wsRef.current.readyState === WebSocket.OPEN || wsRef.current.readyState === WebSocket.CONNECTING)) {
      return;
    }

    try {
      const ws = new WebSocket(WS_URL);

      ws.onopen = () => {
        setIsConnected(true);
        console.log('Connected to AI-WATF WebSocket server:', WS_URL);
      };

      ws.onmessage = handleMessage;

      ws.onclose = () => {
        setIsConnected(false);
        wsRef.current = null;
        console.log('AI-WATF WebSocket disconnected, reconnecting in 3s...');
        reconnectTimeoutRef.current = window.setTimeout(() => connectRef.current(), 3000);
      };

      ws.onerror = (err) => {
        console.warn('AI-WATF WebSocket error:', err);
      };

      wsRef.current = ws;
    } catch (e) {
      console.error('Failed to create WebSocket connection:', e);
      reconnectTimeoutRef.current = window.setTimeout(() => connectRef.current(), 3000);
    }
  }, [handleMessage]);

  useEffect(() => {
    connectRef.current = connect;
  }, [connect]);

  useEffect(() => {
    connect();

    const handleSyncRequest = () => {
      if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
        wsRef.current.send(JSON.stringify({ action: 'sync' }));
      }
    };

    const handleStartCampaign = (e: any) => {
      if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
        wsRef.current.send(JSON.stringify({ action: 'start_campaign', params: e.detail }));
      }
    };

    const handleAbortCampaign = () => {
      if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
        wsRef.current.send(JSON.stringify({ action: 'abort_campaign' }));
      }
    };

    window.addEventListener('aiwatf_request_sync', handleSyncRequest);
    window.addEventListener('aiwatf_start_campaign', handleStartCampaign);
    window.addEventListener('aiwatf_abort_campaign', handleAbortCampaign);

    return () => {
      window.removeEventListener('aiwatf_request_sync', handleSyncRequest);
      window.removeEventListener('aiwatf_start_campaign', handleStartCampaign);
      window.removeEventListener('aiwatf_abort_campaign', handleAbortCampaign);
      if (reconnectTimeoutRef.current) {
        clearTimeout(reconnectTimeoutRef.current);
      }
      if (wsRef.current) {
        wsRef.current.close();
      }
    };
  }, [connect]);

  return { isConnected };
}
