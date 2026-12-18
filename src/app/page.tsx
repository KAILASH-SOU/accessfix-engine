/**
 * Main AccessFix page rendering the interactive HTML accessibility patcher.
 */

import { Workspace } from '@/app/components/Workspace';
import { DEMO_SAMPLES } from '@/infra/samples';

export default function HomePage() {
  return <Workspace samples={DEMO_SAMPLES} />;
}
