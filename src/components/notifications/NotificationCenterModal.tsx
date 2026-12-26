'use client';

import React from 'react';
import { NotificationItem } from '@/lib/types';
import {
  Bell,
  CheckCircle2,
  Clock,
  Printer,
  RotateCcw,
  Sparkles,
  CheckCheck,
} from 'lucide-react';

interface NotificationCenterModalProps {
  isOpen: boolean;
  onClose: () => void;
  notifications: NotificationItem[];
  unreadCount: number;
  onMarkAllRead: () => void;
}

export function NotificationCenterModal({
  isOpen,
  onClose,
  notifications,
  unreadCount,
  onMarkAllRead,
}: NotificationCenterModalProps) {
  if (!isOpen) return null;

  const getNotifIcon = (type: string) => {
    switch (type) {
      case 'order_new':
        return <Bell className="w-4 h-4 text-amber-500" />;
      case 'order_status':
        return <CheckCircle2 className="w-4 h-4 text-blue-500" />;
      case 'refund':
        return <RotateCcw className="w-4 h-4 text-rose-500" />;
      default:
        return <Sparkles className="w-4 h-4 text-indigo-500" />;
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/75 backdrop-blur-sm animate-in fade-in">
      <div className="w-full max-w-sm bg-white dark:bg-slate-900 rounded-3xl shadow-2xl border border-slate-200 dark:border-slate-800 p-5 space-y-4 max-h-[85vh] flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
          <div className="flex items-center gap-2">
            <Bell className="w-5 h-5 text-blue-600" />
            <h3 className="text-sm font-black text-slate-900 dark:text-white">
              Notifications
            </h3>
            {unreadCount > 0 && (
              <span className="px-2 py-0.5 rounded-full bg-blue-600 text-white font-mono text-[10px] font-black">
                {unreadCount} new
              </span>
            )}
          </div>
          <button
            onClick={onClose}
            className="w-7 h-7 rounded-full bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-slate-500 font-bold"
          >
            ×
          </button>
        </div>

        {/* Action bar */}
        {unreadCount > 0 && (
          <div className="flex justify-end">
            <button
              onClick={onMarkAllRead}
              className="text-[11px] text-blue-600 dark:text-blue-400 font-bold flex items-center gap-1 hover:underline"
            >
              <CheckCheck className="w-3.5 h-3.5" />
              <span>Mark all as read</span>
            </button>
          </div>
        )}

        {/* Notifications List */}
        <div className="flex-1 overflow-y-auto space-y-2.5 pr-1">
          {notifications.length === 0 ? (
            <div className="py-12 text-center text-slate-400 space-y-2">
              <Bell className="w-8 h-8 mx-auto opacity-30" />
              <p className="text-xs font-bold">No notifications yet</p>
            </div>
          ) : (
            notifications.map((notif) => {
              const isUnread = !notif.read_at;
              return (
                <div
                  key={notif.id}
                  className={`p-3 rounded-2xl border transition text-left space-y-1 ${
                    isUnread
                      ? 'bg-blue-50/70 dark:bg-blue-950/40 border-blue-200 dark:border-blue-900 shadow-sm'
                      : 'bg-white dark:bg-slate-800/80 border-slate-100 dark:border-slate-800'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-1.5 font-bold text-xs text-slate-900 dark:text-white">
                      {getNotifIcon(notif.type)}
                      <span className="truncate">{notif.title}</span>
                    </div>
                    <span className="font-mono text-[9px] text-slate-400">
                      {new Date(notif.created_at).toLocaleTimeString('en-IN', {
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-600 dark:text-slate-300 leading-snug">
                    {notif.body}
                  </p>
                </div>
              );
            })
          )}
        </div>

        <button
          onClick={onClose}
          className="w-full py-2.5 rounded-2xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 text-xs font-bold"
        >
          Close
        </button>
      </div>
    </div>
  );
}
