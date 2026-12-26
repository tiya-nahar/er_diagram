import { ReactFlowProvider } from 'reactflow';
import { InfiniteCanvas } from './InfiniteCanvas';
import { LeftShapePanel } from './LeftShapePanel';
import { RightPropertiesPanel } from './RightPropertiesPanel';
import { TopToolbar } from './TopToolbar';

export function Layout() {
  return (
    <div className="h-screen overflow-hidden bg-[radial-gradient(circle_at_top_left,_rgba(245,158,11,0.14),_transparent_32%),linear-gradient(180deg,_#fcfcfd_0%,_#f3f4f6_100%)] p-4 text-slate-900">
      <div className="flex h-full flex-col gap-4">
        <TopToolbar />

        <div className="grid min-h-0 flex-1 grid-cols-[17rem_minmax(0,1fr)_22rem] gap-4">
          <LeftShapePanel />

          <ReactFlowProvider>
            <InfiniteCanvas />
          </ReactFlowProvider>

          <RightPropertiesPanel />
        </div>
      </div>
    </div>
  );
}
