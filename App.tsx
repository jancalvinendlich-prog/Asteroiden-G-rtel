import React from 'react';
import { GameEngine } from './components/GameEngine';

const App: React.FC = () => {
  return (
    <div className="w-full h-screen relative bg-slate-900 overflow-hidden">
      <GameEngine />
    </div>
  );
};

export default App;