import type { ReactNode } from 'react';
import type { ImageSourcePropType } from 'react-native';
import { DishResultFrame } from '../components/DishResultFrame';
import { ResultReadNotice } from '../components/ResultReadNotice';
import { WinnerCelebration } from '../components/WinnerCelebration';
import { useWinnerCelebration } from '../hooks/useWinnerCelebration';
import { isWinnerResult, noConsensusReason } from '../model';
import { matchSummary, validScoredResult, type ResultCompanion, type ResultInput, type ResultPresentationActions, type ResultReadState } from '../services/resultPresentation';
import { DishResultScreen } from './DishResultScreen';
import { DishNoConsensusScreen } from './DishNoConsensusScreen';
import { LegacyDishResultScreen } from './LegacyDishResultScreen';
import { ResultLinksSection } from '../components/ResultLinksSection';
import type { ErrorCode } from '../../../data/api/contracts';
import { useImagePrefetch } from '../../../shared/lib/useImagePrefetch';

export type DishResultFlowProps = ResultPresentationActions & {
  input: ResultInput | null;
  readState?: ResultReadState;
  errorCode?: ErrorCode;
  retryCount?: number;
  members?: readonly ResultCompanion[];
  /** Locked roster size; without it no agreement tier is shown. */
  memberCount?: number;
  artworkSources?: Readonly<Record<string, ImageSourcePropType>>;
  celebrate?: boolean;
  children?: ReactNode;
};
export function DishResultFlow({ input, readState = 'ready', errorCode, retryCount, members, memberCount, artworkSources, celebrate = true, children, ...actions }: DishResultFlowProps) {
  const result = input?.capability === 'scored-v4' && validScoredResult(input.result) ? input.result : null;
  const winner = readState === 'ready' && result?.status === 'DECIDED' ? result.topDishes.find(entry => entry.isWinner) : undefined;
  const intro = useWinnerCelebration(celebrate && winner ? result!.resultId : undefined);
  // Podium and winner dialog appear with their photos (3 s at most), not before them.
  const photosReady = useImagePrefetch(winner ? result!.topDishes.map(entry => entry.dish.artwork?.uri) : []);
  const frame = { onHome: actions.onHome, onNewSession: actions.onNewSession };
  if (readState === 'ready') {
    if (input?.capability === 'legacy-unscored-v1') {
      if (isWinnerResult(input.result)) return <LegacyDishResultScreen {...frame} name={input.result.winnerDish.name} />;
      if (noConsensusReason(input.result)) return <DishNoConsensusScreen {...frame} reason={input.result.reasonCode as 'EMPTY_INTERSECTION' | 'ALL_REMOVED'} />;
    }
    if (result?.status === 'NO_CONSENSUS') return <DishNoConsensusScreen {...frame} reason={result.reasonCode as 'EMPTY_INTERSECTION' | 'ALL_REMOVED'} />;
    if (result && winner && !photosReady) return <DishResultFrame onHome={actions.onHome}><ResultReadNotice state="loading" onRetry={actions.onRetryResult} /></DishResultFrame>;
    if (result && winner) return <><DishResultScreen {...frame} result={result} artworkSources={artworkSources} members={members} memberCount={memberCount}><ResultLinksSection result={result} actions={actions} />{children}</DishResultScreen>{intro.visible ? <WinnerCelebration key={result.resultId} winner={winner} match={matchSummary(result, memberCount)} imageSource={artworkSources?.[winner.dish.dishId]} imageScale={1} onDismiss={intro.dismiss} /> : null}</>;
  }
  return <DishResultFrame onHome={actions.onHome}><ResultReadNotice state={readState === 'ready' ? 'error' : readState} errorCode={errorCode} retryCount={retryCount} onRetry={actions.onRetryResult} /></DishResultFrame>;
}
