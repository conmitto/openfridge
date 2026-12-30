BEGIN TRY

BEGIN TRAN;

-- CreateTable
CREATE TABLE [dbo].[User] (
    [id] NVARCHAR(1000) NOT NULL,
    [name] NVARCHAR(1000),
    [email] NVARCHAR(1000) NOT NULL,
    [emailVerified] DATETIME2,
    [image] NVARCHAR(1000),
    [createdAt] DATETIME2 NOT NULL CONSTRAINT [User_createdAt_df] DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT [User_pkey] PRIMARY KEY CLUSTERED ([id]),
    CONSTRAINT [User_email_key] UNIQUE NONCLUSTERED ([email])
);

-- CreateTable
CREATE TABLE [dbo].[Account] (
    [id] NVARCHAR(1000) NOT NULL,
    [userId] NVARCHAR(1000) NOT NULL,
    [type] NVARCHAR(1000) NOT NULL,
    [provider] NVARCHAR(1000) NOT NULL,
    [providerAccountId] NVARCHAR(1000) NOT NULL,
    [refresh_token] NVARCHAR(max),
    [access_token] NVARCHAR(max),
    [expires_at] INT,
    [token_type] NVARCHAR(1000),
    [scope] NVARCHAR(1000),
    [id_token] NVARCHAR(max),
    [session_state] NVARCHAR(1000),
    CONSTRAINT [Account_pkey] PRIMARY KEY CLUSTERED ([id]),
    CONSTRAINT [Account_provider_providerAccountId_key] UNIQUE NONCLUSTERED ([provider],[providerAccountId])
);

-- CreateTable
CREATE TABLE [dbo].[Session] (
    [id] NVARCHAR(1000) NOT NULL,
    [sessionToken] NVARCHAR(1000) NOT NULL,
    [userId] NVARCHAR(1000) NOT NULL,
    [expires] DATETIME2 NOT NULL,
    CONSTRAINT [Session_pkey] PRIMARY KEY CLUSTERED ([id]),
    CONSTRAINT [Session_sessionToken_key] UNIQUE NONCLUSTERED ([sessionToken])
);

-- CreateTable
CREATE TABLE [dbo].[VerificationToken] (
    [identifier] NVARCHAR(1000) NOT NULL,
    [token] NVARCHAR(1000) NOT NULL,
    [expires] DATETIME2 NOT NULL,
    CONSTRAINT [VerificationToken_token_key] UNIQUE NONCLUSTERED ([token]),
    CONSTRAINT [VerificationToken_identifier_token_key] UNIQUE NONCLUSTERED ([identifier],[token])
);

-- CreateTable
CREATE TABLE [dbo].[Org] (
    [id] NVARCHAR(1000) NOT NULL,
    [name] NVARCHAR(120) NOT NULL,
    [currency] VARCHAR(3) NOT NULL CONSTRAINT [Org_currency_df] DEFAULT 'SGD',
    [staffKeyCipher] NVARCHAR(1000),
    [createdAt] DATETIME2 NOT NULL CONSTRAINT [Org_createdAt_df] DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT [Org_pkey] PRIMARY KEY CLUSTERED ([id])
);

-- CreateTable
CREATE TABLE [dbo].[Membership] (
    [id] NVARCHAR(1000) NOT NULL,
    [userId] NVARCHAR(1000) NOT NULL,
    [orgId] NVARCHAR(1000) NOT NULL,
    [role] VARCHAR(20) NOT NULL CONSTRAINT [Membership_role_df] DEFAULT 'owner',
    [createdAt] DATETIME2 NOT NULL CONSTRAINT [Membership_createdAt_df] DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT [Membership_pkey] PRIMARY KEY CLUSTERED ([id]),
    CONSTRAINT [Membership_userId_key] UNIQUE NONCLUSTERED ([userId])
);

-- CreateTable
CREATE TABLE [dbo].[Kiosk] (
    [id] NVARCHAR(1000) NOT NULL,
    [orgId] NVARCHAR(1000) NOT NULL,
    [name] NVARCHAR(80) NOT NULL,
    [doKeyCipher] NVARCHAR(1000) NOT NULL,
    [doStorageLocationId] INT NOT NULL,
    [doLocationName] NVARCHAR(200) NOT NULL,
    [deviceTokenHash] VARCHAR(64),
    [pairedAt] DATETIME2,
    [pairingCodeHash] VARCHAR(64),
    [pairingExpiresAt] DATETIME2,
    [cameraEnabled] BIT NOT NULL CONSTRAINT [Kiosk_cameraEnabled_df] DEFAULT 0,
    [active] BIT NOT NULL CONSTRAINT [Kiosk_active_df] DEFAULT 1,
    [createdAt] DATETIME2 NOT NULL CONSTRAINT [Kiosk_createdAt_df] DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT [Kiosk_pkey] PRIMARY KEY CLUSTERED ([id]),
    CONSTRAINT [Kiosk_deviceTokenHash_key] UNIQUE NONCLUSTERED ([deviceTokenHash])
);

-- CreateTable
CREATE TABLE [dbo].[TapSession] (
    [id] NVARCHAR(1000) NOT NULL,
    [kioskId] NVARCHAR(1000) NOT NULL,
    [status] VARCHAR(12) NOT NULL,
    [consumerId] INT,
    [consumerName] NVARCHAR(120),
    [pendingBadge] VARCHAR(64),
    [enrolAttempts] INT NOT NULL CONSTRAINT [TapSession_enrolAttempts_df] DEFAULT 0,
    [idempotencyKey] VARCHAR(100) NOT NULL,
    [takeLines] NVARCHAR(4000),
    [takeId] INT,
    [total] DECIMAL(18,4),
    [startedAt] DATETIME2 NOT NULL CONSTRAINT [TapSession_startedAt_df] DEFAULT CURRENT_TIMESTAMP,
    [expiresAt] DATETIME2 NOT NULL,
    [endedAt] DATETIME2,
    CONSTRAINT [TapSession_pkey] PRIMARY KEY CLUSTERED ([id]),
    CONSTRAINT [TapSession_idempotencyKey_key] UNIQUE NONCLUSTERED ([idempotencyKey])
);

-- CreateTable
CREATE TABLE [dbo].[BadgeLink] (
    [id] NVARCHAR(1000) NOT NULL,
    [orgId] NVARCHAR(1000) NOT NULL,
    [kioskId] NVARCHAR(1000),
    [consumerId] INT NOT NULL,
    [externalStaffId] NVARCHAR(64) NOT NULL,
    [consumerName] NVARCHAR(120) NOT NULL,
    [linkedAt] DATETIME2 NOT NULL CONSTRAINT [BadgeLink_linkedAt_df] DEFAULT CURRENT_TIMESTAMP,
    [undoneAt] DATETIME2,
    [undoneByUserId] NVARCHAR(1000),
    CONSTRAINT [BadgeLink_pkey] PRIMARY KEY CLUSTERED ([id])
);

-- CreateIndex
CREATE NONCLUSTERED INDEX [Membership_orgId_idx] ON [dbo].[Membership]([orgId]);

-- CreateIndex
CREATE NONCLUSTERED INDEX [Kiosk_orgId_idx] ON [dbo].[Kiosk]([orgId]);

-- CreateIndex
CREATE NONCLUSTERED INDEX [TapSession_kioskId_startedAt_idx] ON [dbo].[TapSession]([kioskId], [startedAt]);

-- CreateIndex
CREATE NONCLUSTERED INDEX [BadgeLink_orgId_linkedAt_idx] ON [dbo].[BadgeLink]([orgId], [linkedAt]);

-- CreateIndex
CREATE NONCLUSTERED INDEX [BadgeLink_kioskId_linkedAt_idx] ON [dbo].[BadgeLink]([kioskId], [linkedAt]);

-- AddForeignKey
ALTER TABLE [dbo].[Account] ADD CONSTRAINT [Account_userId_fkey] FOREIGN KEY ([userId]) REFERENCES [dbo].[User]([id]) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE [dbo].[Session] ADD CONSTRAINT [Session_userId_fkey] FOREIGN KEY ([userId]) REFERENCES [dbo].[User]([id]) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE [dbo].[Membership] ADD CONSTRAINT [Membership_userId_fkey] FOREIGN KEY ([userId]) REFERENCES [dbo].[User]([id]) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE [dbo].[Membership] ADD CONSTRAINT [Membership_orgId_fkey] FOREIGN KEY ([orgId]) REFERENCES [dbo].[Org]([id]) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE [dbo].[Kiosk] ADD CONSTRAINT [Kiosk_orgId_fkey] FOREIGN KEY ([orgId]) REFERENCES [dbo].[Org]([id]) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE [dbo].[TapSession] ADD CONSTRAINT [TapSession_kioskId_fkey] FOREIGN KEY ([kioskId]) REFERENCES [dbo].[Kiosk]([id]) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE [dbo].[BadgeLink] ADD CONSTRAINT [BadgeLink_orgId_fkey] FOREIGN KEY ([orgId]) REFERENCES [dbo].[Org]([id]) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE [dbo].[BadgeLink] ADD CONSTRAINT [BadgeLink_kioskId_fkey] FOREIGN KEY ([kioskId]) REFERENCES [dbo].[Kiosk]([id]) ON DELETE NO ACTION ON UPDATE NO ACTION;

COMMIT TRAN;

END TRY
BEGIN CATCH

IF @@TRANCOUNT > 0
BEGIN
    ROLLBACK TRAN;
END;
THROW

END CATCH
