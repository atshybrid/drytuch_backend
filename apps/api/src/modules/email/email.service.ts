import { BadRequestException, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import nodemailer from 'nodemailer';

export type WorkspaceSmtpConfig = {
  host: string;
  port: number;
  secure: boolean;
  user: string;
  pass: string;
  from: string;
  fromName: string;
};

export type WorkspaceEmailConfig = {
  provider: 'resend' | 'smtp';
  from: string;
  fromName: string;
  replyTo?: string;
  resendApiKey?: string;
  smtp?: WorkspaceSmtpConfig;
};

@Injectable()
export class EmailService {
  private readonly logger = new Logger(EmailService.name);

  constructor(private readonly config: ConfigService) {}

  private transporter(smtp: WorkspaceSmtpConfig) {
    return nodemailer.createTransport({
      host: smtp.host,
      port: smtp.port,
      secure: smtp.secure,
      auth: { user: smtp.user, pass: smtp.pass },
      connectionTimeout: 15000,
      greetingTimeout: 15000,
    });
  }

  async verifyConfig(config: WorkspaceEmailConfig): Promise<void> {
    if (config.provider === 'resend') {
      await this.verifyResendKey(config.resendApiKey!);
      return;
    }
    if (!config.smtp) throw new BadRequestException('SMTP not configured');
    const transport = this.transporter(config.smtp);
    await transport.verify();
  }

  async sendWorkspaceEmail(
    config: WorkspaceEmailConfig,
    opts: {
      to: string;
      subject: string;
      html: string;
      text?: string;
      attachments?: Array<{ filename: string; content: string }>;
    },
  ): Promise<{ messageId: string; provider: string }> {
    if (config.provider === 'resend') {
      const sent = await this.sendViaResend(config, opts);
      return { messageId: sent.messageId, provider: 'resend' };
    }
    if (!config.smtp) throw new BadRequestException('SMTP not configured');
    const transport = this.transporter(config.smtp);
    const info = await transport.sendMail({
      from: `"${config.fromName.replace(/"/g, '')}" <${config.from}>`,
      to: opts.to,
      subject: opts.subject,
      html: opts.html,
      text: opts.text,
      attachments: opts.attachments?.map((a) => ({
        filename: a.filename,
        content: a.content,
      })),
    });
    this.logger.log(`SMTP email sent to ${opts.to}: ${info.messageId}`);
    return { messageId: String(info.messageId ?? ''), provider: 'smtp' };
  }

  /** @deprecated Use sendWorkspaceEmail */
  async sendHtml(
    config: WorkspaceSmtpConfig,
    opts: { to: string; subject: string; html: string; text?: string },
  ): Promise<{ messageId: string }> {
    const sent = await this.sendWorkspaceEmail(
      { provider: 'smtp', from: config.from, fromName: config.fromName, smtp: config },
      opts,
    );
    return { messageId: sent.messageId };
  }

  private async verifyResendKey(apiKey: string): Promise<void> {
    const res = await fetch('https://api.resend.com/domains', {
      headers: { Authorization: `Bearer ${apiKey}` },
    });
    if (res.status === 401 || res.status === 403) {
      throw new BadRequestException('Invalid Resend API key');
    }
    if (!res.ok) {
      const body = await res.text();
      throw new BadRequestException(`Resend API error: ${body.slice(0, 200)}`);
    }
  }

  private resolveResendFromAddress(
    from: string,
    customDomain?: string | null,
  ): { from: string; replyTo?: string } {
    const sendingSubdomain =
      this.config.get<string>('RESEND_SENDING_SUBDOMAIN')?.trim() || 'send';
    if (!sendingSubdomain) return { from };

    const match = from.match(/^([^@]+)@([a-z0-9.-]+)$/i);
    if (!match) return { from };

    const [, local, domain] = match;
    const root = (customDomain?.trim() || domain).toLowerCase();
    const domainLower = domain.toLowerCase();

    if (domainLower === root) {
      const sendFrom = `${local}@${sendingSubdomain}.${root}`;
      return { from: sendFrom, replyTo: from };
    }
    return { from };
  }

  private async sendViaResend(
    config: WorkspaceEmailConfig,
    opts: {
      to: string;
      subject: string;
      html: string;
      text?: string;
      attachments?: Array<{ filename: string; content: string }>;
    },
  ): Promise<{ messageId: string }> {
    const apiKey = config.resendApiKey?.trim();
    if (!apiKey) {
      throw new BadRequestException('Resend API key not configured');
    }

    const body: Record<string, unknown> = {
      from: `${config.fromName.replace(/"/g, '')} <${config.from}>`,
      to: [opts.to],
      subject: opts.subject,
      html: opts.html,
      text: opts.text,
    };
    if (config.replyTo) {
      body.reply_to = config.replyTo;
    }
    if (opts.attachments?.length) {
      body.attachments = opts.attachments.map((a) => ({
        filename: a.filename,
        content: Buffer.from(a.content, 'utf8').toString('base64'),
      }));
    }

    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(body),
    });

    const json = (await res.json()) as { id?: string; message?: string; name?: string };
    if (!res.ok) {
      const msg = json.message || JSON.stringify(json).slice(0, 300);
      this.logger.warn(`Resend send failed (${res.status}): ${msg}`);
      throw new BadRequestException(`Resend: ${msg}`);
    }

    this.logger.log(`Resend email sent from ${config.from} to ${opts.to}: ${json.id}`);
    return { messageId: String(json.id ?? '') };
  }

  /** Resolve workspace email transport (HTTPS API preferred on cloud VPS). */
  buildWorkspaceEmailConfig(settings: {
    emailEnabled: boolean;
    emailProvider?: string | null;
    email?: string | null;
    customDomain?: string | null;
    smtpUser?: string | null;
    smtpPassword?: string | null;
    smtpHost?: string | null;
    smtpPort?: number;
    smtpSecure?: boolean;
    smtpFromName?: string | null;
    resendApiKey?: string | null;
    propertyName: string;
  }): WorkspaceEmailConfig | null {
    if (!settings.emailEnabled) return null;

    const rawFrom = settings.smtpUser?.trim() || settings.email?.trim();
    if (!rawFrom) return null;

    const fromName = settings.smtpFromName?.trim() || settings.propertyName;
    const envResend = this.config.get<string>('RESEND_API_KEY')?.trim();
    const settingsResend = settings.resendApiKey?.trim();
    const resendApiKey = settingsResend || envResend;
    const preferApi =
      settings.emailProvider === 'resend' ||
      settings.emailProvider === 'api' ||
      (!settings.emailProvider && resendApiKey);

    if (preferApi && resendApiKey) {
      const { from, replyTo } = this.resolveResendFromAddress(
        rawFrom,
        settings.customDomain,
      );
      return { provider: 'resend', from, fromName, replyTo, resendApiKey };
    }

    const pass = settings.smtpPassword?.trim();
    const user = settings.smtpUser?.trim();
    if (!user || !pass) {
      if (resendApiKey) {
        const { from, replyTo } = this.resolveResendFromAddress(
          rawFrom,
          settings.customDomain,
        );
        return { provider: 'resend', from, fromName, replyTo, resendApiKey };
      }
      return null;
    }

    return {
      provider: 'smtp',
      from: user,
      fromName,
      smtp: {
        host: settings.smtpHost?.trim() || 'smtpout.secureserver.net',
        port: settings.smtpPort || 465,
        secure: settings.smtpSecure ?? true,
        user,
        pass,
        from: user,
        fromName,
      },
    };
  }
}
