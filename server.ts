import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

interface FirebaseClientConfig {
  apiKey: string;
}

interface OrderNotifyItem {
  name: string;
  sku: string;
  variant: string;
  quantity: number;
  lineTotal: number;
}

interface OrderNotifyBody {
  orderId: string;
  trackingCode: string;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  shippingAddress: string;
  city: string;
  country: string;
  paymentMethod: string;
  paymentSummary: string;
  totalAmount: number;
  items: OrderNotifyItem[];
}

function loadFirebaseApiKey(): string {
  try {
    const configPath = path.resolve(__dirname, 'firebase-applet-config.json');
    const raw = fs.readFileSync(configPath, 'utf-8');
    const parsed = JSON.parse(raw) as FirebaseClientConfig;
    return parsed.apiKey || '';
  } catch {
    return '';
  }
}

function escapeHtml(value: unknown): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function getAdminRecipients(): string[] {
  const raw = process.env.ADMIN_NOTIFY_EMAILS || 'kogobright81@gmail.com';
  return raw
    .split(',')
    .map((e) => e.trim())
    .filter((e) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e));
}

async function verifyFirebaseIdToken(idToken: string, apiKey: string): Promise<{ uid: string; email?: string } | null> {
  if (!idToken || !apiKey) return null;
  try {
    const res = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(apiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken }),
      }
    );
    if (!res.ok) return null;
    const data = (await res.json()) as { users?: Array<{ localId?: string; email?: string }> };
    const user = data.users?.[0];
    if (!user?.localId) return null;
    return { uid: user.localId, email: user.email };
  } catch {
    return null;
  }
}

async function createServer() {
  const app = express();
  const port = Number(process.env.PORT || 3000);
  const firebaseApiKey = loadFirebaseApiKey();

  app.use(express.json({ limit: '512kb' }));

  app.get('/api/orders/notify-status', (_req: Request, res: Response) => {
    const recipients = getAdminRecipients();
    const configured = Boolean(process.env.RESEND_API_KEY);
    res.json({
      configured,
      provider: configured ? 'Resend Email API' : 'Unconfigured',
      recipientCount: recipients.length,
    });
  });

  app.post('/api/orders/notify', async (req: Request, res: Response) => {
    const authHeader = req.headers.authorization || '';
    const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';

    const verifiedUser = await verifyFirebaseIdToken(token, firebaseApiKey);
    if (!verifiedUser) {
      res.status(401).json({ delivered: false, error: 'Unauthorized request.' });
      return;
    }

    const body = (req.body || {}) as Partial<OrderNotifyBody>;
    if (!body.orderId || !body.trackingCode || !Array.isArray(body.items)) {
      res.status(400).json({ delivered: false, error: 'Invalid order payload.' });
      return;
    }

    const resendKey = process.env.RESEND_API_KEY;
    if (!resendKey) {
      res.status(200).json({
        delivered: false,
        reason: 'email_provider_not_configured',
      });
      return;
    }

    const recipients = getAdminRecipients();
    if (recipients.length === 0) {
      res.status(200).json({
        delivered: false,
        reason: 'no_admin_recipients',
      });
      return;
    }

    const fromEmail = process.env.RESEND_FROM_EMAIL || 'COMFORT EMPIRE <orders@resend.dev>';
    const itemsRows = body.items
      .slice(0, 50)
      .map(
        (item) => `
        <tr>
          <td style="padding:8px 12px;border-bottom:1px solid #E5E2DC;">${escapeHtml(item.name)} (${escapeHtml(item.variant)})<br/><span style="color:#78716C;font-size:12px;">${escapeHtml(item.sku)}</span></td>
          <td style="padding:8px 12px;border-bottom:1px solid #E5E2DC;text-align:center;">GHS ${Number(item.quantity) || 1}</td>
          <td style="padding:8px 12px;border-bottom:1px solid #E5E2DC;text-align:right;">GHS ${Number(item.lineTotal || 0).toFixed(2)}</td>
        </tr>`
      )
      .join('');

    const html = `
      <div style="font-family:Arial,sans-serif;max-width:640px;margin:0 auto;color:#141413;background:#FAF9F7;padding:24px;border:1px solid #E5E2DC;">
        <p style="font-size:11px;letter-spacing:2px;text-transform:uppercase;color:#9A7B4F;margin:0 0 8px;">COMFORT EMPIRE — NEW ORDER</p>
        <h1 style="font-size:22px;margin:0 0 16px;">Order ${escapeHtml(body.trackingCode)} Placed</h1>
        <p style="font-size:14px;color:#57534E;margin:0 0 20px;">
          A new order has been submitted and is ready for verification in <strong>Admin</strong>.
        </p>
        <div style="background:#FFFFFF;border:1px solid #E5E2DC;padding:16px;margin-bottom:20px;font-size:13px;line-height:1.6;">
          <div><strong>Customer:</strong> ${escapeHtml(body.customerName)} (${escapeHtml(body.customerEmail)})</div>
          <div><strong>Phone:</strong> ${escapeHtml(body.customerPhone)}</div>
          <div><strong>Destination:</strong> ${escapeHtml(body.shippingAddress)}, ${escapeHtml(body.city)}, ${escapeHtml(body.country)}</div>
          <div><strong>Payment:</strong> ${escapeHtml(body.paymentMethod)} — ${escapeHtml(body.paymentSummary)}</div>
        </div>
        <table style="width:100%;border-collapse:collapse;background:#FFFFFF;border:1px solid #E5E2DC;font-size:13px;margin-bottom:20px;">
          <thead>
            <tr style="background:#F3EFE8;text-align:left;">
              <th style="padding:8px 12px;">Item</th>
              <th style="padding:8px 12px;text-align:center;">Qty</th>
              <th style="padding:8px 12px;text-align:right;">Total</th>
            </tr>
          </thead>
          <tbody>${itemsRows}</tbody>
        </table>
        <p style="font-size:16px;font-weight:bold;text-align:right;margin:0;">
          Order Total: GHS ${Number(body.totalAmount || 0).toFixed(2)}
        </p>
      </div>
    `;

    try {
      const resendRes = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${resendKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          from: fromEmail,
          to: recipients,
          subject: `COMFORT EMPIRE: New Order ${String(body.trackingCode)} ($${Number(body.totalAmount || 0).toFixed(2)})`,
          html,
        }),
      });

      if (!resendRes.ok) {
        const errText = await resendRes.text();
        res.status(502).json({ delivered: false, error: errText.slice(0, 200) });
        return;
      }

      res.json({ delivered: true, recipientsCount: recipients.length });
    } catch (err) {
      res.status(500).json({
        delivered: false,
        error: err instanceof Error ? err.message : 'Email delivery error.',
      });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(port, '0.0.0.0', () => {
    console.log(`COMFORT EMPIRE server running on http://0.0.0.0:${port}`);
  });
}

void createServer();
