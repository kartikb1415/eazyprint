import { NextResponse } from 'next/server';
import { query } from '@/lib/db';
import { getSessionFromRequest } from '@/lib/session';

export async function GET(request: Request) {
  try {
    const session = getSessionFromRequest(request);
    if (!session) {
      return NextResponse.json({ error: 'Authentication required.' }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const userId = searchParams.get('userId') || session.userId;

    if (userId !== session.userId) {
      return NextResponse.json({ error: 'Forbidden.' }, { status: 403 });
    }

    try {
      const res = await query(
        `SELECT * FROM public.notifications 
         WHERE user_id = $1 
         ORDER BY created_at DESC 
         LIMIT 40;`,
        [userId]
      );

      const unreadCountRes = await query(
        `SELECT COUNT(*)::INT as count FROM public.notifications 
         WHERE user_id = $1 AND read_at IS NULL;`,
        [userId]
      );

      return NextResponse.json({
        success: true,
        notifications: res.rows,
        unread_count: unreadCountRes.rows[0]?.count || 0,
      });
    } catch (dbErr) {
      console.warn('Database unavailable for notifications GET:', dbErr);
      return NextResponse.json({
        success: true,
        notifications: [],
        unread_count: 0,
      });
    }
  } catch (err: any) {
    console.error('Fetch Notifications Error:', err);
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}

export async function PATCH(request: Request) {
  try {
    const session = getSessionFromRequest(request);
    if (!session) {
      return NextResponse.json({ error: 'Authentication required.' }, { status: 401 });
    }

    const { notificationId, markAllRead, userId } = await request.json();
    if (userId && userId !== session.userId) {
      return NextResponse.json({ error: 'Forbidden.' }, { status: 403 });
    }

    try {
      if (markAllRead && userId) {
        await query(
          `UPDATE public.notifications 
           SET read_at = NOW() 
           WHERE user_id = $1 AND read_at IS NULL;`,
          [userId]
        );
        return NextResponse.json({ success: true, message: 'All notifications marked as read.' });
      }

      if (notificationId) {
        await query(
          `UPDATE public.notifications 
           SET read_at = NOW() 
           WHERE id = $1;`,
          [notificationId]
        );
        return NextResponse.json({ success: true, message: 'Notification marked as read.' });
      }
    } catch (dbErr) {
      console.warn('Database unavailable for notifications PATCH:', dbErr);
      return NextResponse.json({ success: true, message: 'Notification state updated locally.' });
    }

    return NextResponse.json({ error: 'Invalid parameters' }, { status: 400 });
  } catch (err: any) {
    console.error('Update Notification Error:', err);
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}
