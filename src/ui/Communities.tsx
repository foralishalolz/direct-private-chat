import { useState } from 'react';
import { Plus, Search as Magnifier } from 'lucide-react';
import { Circle, Search } from './UI';
import Groups from './Groups';

export default function Communities() {
  const [q, setQ] = useState('');
  const [searching, search] = useState(false);
  return (
    <div className="com-page full">
      <div className="scroll full">
        <div className="toolbar">
          <Circle
            label="Search groups"
            aria-expanded={searching}
            onClick={() => {
              setQ('');
              search(!searching);
            }}
          >
            <Magnifier size={21} />
          </Circle>
          <span className="flex1" />
          <Circle
            label="Create group"
            className="lilac-primary"
            onClick={() => window.dispatchEvent(new Event('bc:new-group'))}
          >
            <Plus size={26} />
          </Circle>
        </div>
        <h1>Communities</h1>
        {searching && <Search label="Search groups" value={q} onChange={setQ} />}
        <Groups showAll community query={q.trim().toLowerCase()} />
      </div>
    </div>
  );
}
