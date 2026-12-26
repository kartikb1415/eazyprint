'use client';

import React from 'react';
import { Camera, Check } from 'lucide-react';

interface AvatarPickerProps {
  selectedUrl: string;
  onSelect: (url: string) => void;
  role?: 'customer' | 'shop_owner' | null;
}

const PRESET_AVATARS = [
  { id: '1', url: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=150&q=80', label: 'Avatar 1' },
  { id: '2', url: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=crop&w=150&q=80', label: 'Avatar 2' },
  { id: '3', url: 'https://images.unsplash.com/photo-1494790108377-be9c29b29330?auto=format&fit=crop&w=150&q=80', label: 'Avatar 3' },
  { id: '4', url: 'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?auto=format&fit=crop&w=150&q=80', label: 'Avatar 4' },
  { id: '5', url: 'https://images.unsplash.com/photo-1573496359142-b8d87734a5a2?auto=format&fit=crop&w=150&q=80', label: 'Avatar 5' },
];

export function AvatarPicker({ selectedUrl, onSelect, role }: AvatarPickerProps) {
  const currentAvatar = selectedUrl || PRESET_AVATARS[0].url;

  return (
    <div className="flex flex-col items-center my-3">
      {/* Current Preview */}
      <div className="relative group">
        <div className="w-24 h-24 rounded-full overflow-hidden border-4 border-blue-600 dark:border-blue-500 shadow-xl bg-slate-100 dark:bg-slate-800 flex items-center justify-center">
          {currentAvatar ? (
            <img
              src={currentAvatar}
              alt="Profile preview"
              className="w-full h-full object-cover"
            />
          ) : (
            <Camera className="w-8 h-8 text-slate-400" />
          )}
        </div>

        <div className="absolute bottom-0 right-0 bg-blue-600 text-white p-1.5 rounded-full shadow border-2 border-white dark:border-slate-900">
          <Camera className="w-3.5 h-3.5" />
        </div>
      </div>

      <p className="text-xs text-slate-500 dark:text-slate-400 mt-2 font-medium">
        Choose an avatar
      </p>

      {/* Preset options */}
      <div className="flex items-center gap-2.5 mt-2.5">
        {PRESET_AVATARS.map((avatar) => {
          const isSelected = selectedUrl === avatar.url;
          return (
            <button
              key={avatar.id}
              type="button"
              onClick={() => onSelect(avatar.url)}
              className={`relative w-10 h-10 rounded-full overflow-hidden border-2 transition-transform active:scale-95 ${
                isSelected
                  ? 'border-blue-600 ring-2 ring-blue-500/30 scale-105'
                  : 'border-transparent hover:border-slate-300 dark:hover:border-slate-600 opacity-80 hover:opacity-100'
              }`}
            >
              <img
                src={avatar.url}
                alt={avatar.label}
                className="w-full h-full object-cover"
              />
              {isSelected && (
                <div className="absolute inset-0 bg-blue-600/30 flex items-center justify-center">
                  <Check className="w-3.5 h-3.5 text-white stroke-[3]" />
                </div>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}
