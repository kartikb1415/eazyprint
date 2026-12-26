import { NextResponse } from 'next/server';
import { query } from '@/lib/db';
import { attachSessionCookie, getSessionFromRequest } from '@/lib/session';

export async function GET(request: Request) {
  try {
    const session = getSessionFromRequest(request);
    if (!session) {
      return NextResponse.json({ error: 'Authentication required.' }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const id = searchParams.get('id');
    const phone = searchParams.get('phone');

    if (!id && !phone) {
      return NextResponse.json({ error: 'User ID or Phone is required.' }, { status: 400 });
    }

    if ((id && id !== session.userId) || (phone && phone !== session.phone)) {
      return NextResponse.json({ error: 'Forbidden.' }, { status: 403 });
    }

    try {
      const res = id
        ? await query(`SELECT * FROM public.profiles WHERE id = $1 LIMIT 1`, [id])
        : await query(`SELECT * FROM public.profiles WHERE phone = $1 LIMIT 1`, [phone]);

      if (res.rows.length === 0) {
        return NextResponse.json({ error: 'Profile not found.' }, { status: 404 });
      }

      return NextResponse.json({ profile: res.rows[0] });
    } catch (dbErr) {
      console.warn('Database unavailable in profile GET, falling back:', dbErr);
      const isShopOwner = session.role === 'shop_owner' || id === 'demo-shopkeeper-uuid' || (phone && phone.includes('91234'));
      return NextResponse.json({
        profile: {
          id: session.userId,
          phone: session.phone,
          role: session.role || (isShopOwner ? 'shop_owner' : 'customer'),
          full_name: isShopOwner ? 'Sri Balaji Xerox & Digital' : 'Demo Customer',
          created_at: new Date().toISOString(),
        },
      });
    }
  } catch (error: any) {
    console.error('Get Profile Error:', error);
    return NextResponse.json(
      { error: error.message || 'Failed to fetch profile.' },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  try {
    const session = getSessionFromRequest(request);
    if (!session) {
      return NextResponse.json({ error: 'Authentication required.' }, { status: 401 });
    }

    const body = await request.json();
    const { id, phone, full_name, email, role, shop_name, avatar_url } = body;

    if (!id && !phone) {
      return NextResponse.json({ error: 'User ID or Phone is required.' }, { status: 400 });
    }

    if ((id && id !== session.userId) || (phone && phone !== session.phone)) {
      return NextResponse.json({ error: 'Forbidden.' }, { status: 403 });
    }

    let updatedProfile: any = null;

    try {
      // Build dynamic update
      const updates: string[] = ['updated_at = NOW()'];
      const values: any[] = [];
      let counter = 1;

      if (full_name !== undefined) {
        updates.push(`full_name = $${counter++}`);
        values.push(full_name);
      }
      if (email !== undefined) {
        updates.push(`email = $${counter++}`);
        values.push(email);
      }
      if (role !== undefined) {
        updates.push(`role = $${counter++}`);
        values.push(role);
      }
      if (shop_name !== undefined) {
        updates.push(`shop_name = $${counter++}`);
        values.push(shop_name);
      }
      if (avatar_url !== undefined) {
        updates.push(`avatar_url = $${counter++}`);
        values.push(avatar_url);
      }

      const identifierClause = id
        ? `WHERE id = $${counter}`
        : `WHERE phone = $${counter}`;
      values.push(id || phone);

      const updateSql = `
        UPDATE public.profiles
        SET ${updates.join(', ')}
        ${identifierClause}
        RETURNING *;
      `;

      const res = await query(updateSql, values);

      if (res.rows.length === 0) {
        return NextResponse.json({ error: 'Profile not found for update.' }, { status: 404 });
      }

      updatedProfile = res.rows[0];
    } catch (dbErr) {
      console.warn('Database unavailable in profile POST, falling back:', dbErr);
      updatedProfile = {
        id: session.userId,
        phone: session.phone,
        full_name: full_name || 'Demo User',
        email,
        role: role || session.role || 'customer',
        shop_name,
        avatar_url,
        updated_at: new Date().toISOString(),
      };
    }

    const response = NextResponse.json({
      success: true,
      profile: updatedProfile,
    });

    return attachSessionCookie(response, {
      userId: String(updatedProfile.id || session.userId),
      phone: String(updatedProfile.phone || session.phone),
      role: updatedProfile.role || session.role || null,
    });
  } catch (error: any) {
    console.error('Update Profile Error:', error);
    return NextResponse.json(
      { error: error.message || 'Failed to update profile.' },
      { status: 500 }
    );
  }
}
