import { ClimbGrid, GridSkeleton } from '../../components/ClimbGrid';
import { myClimbs } from '../../lib/grid';
import { ME } from '../../lib/logic';
import { useStore } from '../../lib/store';

export function MeSection() {
  const { state, cloud } = useStore();
  const climbs = myClimbs(state, ME);
  return (
    // edge to edge
    <div className="-mx-4 -mt-1">
      {climbs.length > 0 ? (
        <ClimbGrid climbs={climbs} />
      ) : cloud?.status === 'loading' ? (
        <GridSkeleton />
      ) : (
        <div className="flex flex-col gap-1 px-4 py-10 text-center">
          <p className="text-[17px] font-bold">No climbs yet</p>
          <p className="text-[15px] text-muted">Tap + to film your first one. Drafts show up here too.</p>
        </div>
      )}
    </div>
  );
}
