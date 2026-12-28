import { examples } from '../model/examples';
import { go } from '../route';
import { openExample } from '../store/openExample';
import { DesignCard } from './DesignCard';

export function ExamplesPage() {
  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">Examples</h1>
        <p className="mt-1 text-slate-600">Open one and change anything you like.</p>
      </div>
      <ul className="grid grid-cols-[repeat(auto-fill,minmax(min(270px,100%),1fr))] gap-5">
        {examples.map((example) => (
          <DesignCard
            key={example.model.id}
            model={example.model}
            onOpen={() => {
              openExample(example);
              go('/design');
            }}
          >
            {example.about}
          </DesignCard>
        ))}
      </ul>
    </div>
  );
}
