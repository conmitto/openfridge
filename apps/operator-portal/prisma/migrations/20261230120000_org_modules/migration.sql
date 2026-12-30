-- What an org's kiosks offer moves to the org: staff passes, card payments, camera, smart lock.
-- The camera was a per-kiosk switch; an org that had it on for any kiosk keeps it on.
--
-- SQL Server lets a UNIQUE constraint hold only one NULL, so a second unpaired kiosk (or a second
-- pass session, which has no payment) could not be saved. Both columns get a filtered unique index
-- instead. Prisma doesn't model filtered indexes; `prisma migrate deploy` applies this as written.
BEGIN TRY

BEGIN TRAN;

ALTER TABLE [dbo].[Org] ADD [passesEnabled] BIT NOT NULL CONSTRAINT [Org_passesEnabled_df] DEFAULT 1,
[cardEnabled] BIT NOT NULL CONSTRAINT [Org_cardEnabled_df] DEFAULT 0,
[cameraEnabled] BIT NOT NULL CONSTRAINT [Org_cameraEnabled_df] DEFAULT 0,
[lockEnabled] BIT NOT NULL CONSTRAINT [Org_lockEnabled_df] DEFAULT 0;

-- In its own batch: the new column doesn't exist when this batch is compiled.
EXEC('UPDATE o SET o.[cameraEnabled] = 1 FROM [dbo].[Org] o
      WHERE EXISTS (SELECT 1 FROM [dbo].[Kiosk] k WHERE k.[orgId] = o.[id] AND k.[cameraEnabled] = 1)');

ALTER TABLE [dbo].[Kiosk] DROP CONSTRAINT [Kiosk_cameraEnabled_df];
ALTER TABLE [dbo].[Kiosk] DROP COLUMN [cameraEnabled];

ALTER TABLE [dbo].[Kiosk] DROP CONSTRAINT [Kiosk_deviceTokenHash_key];
CREATE UNIQUE NONCLUSTERED INDEX [Kiosk_deviceTokenHash_key] ON [dbo].[Kiosk]([deviceTokenHash]) WHERE [deviceTokenHash] IS NOT NULL;

ALTER TABLE [dbo].[TapSession] ADD [mode] VARCHAR(8) NOT NULL CONSTRAINT [TapSession_mode_df] DEFAULT 'pass',
[paymentIntentId] VARCHAR(100);

EXEC('CREATE UNIQUE NONCLUSTERED INDEX [TapSession_paymentIntentId_key] ON [dbo].[TapSession]([paymentIntentId]) WHERE [paymentIntentId] IS NOT NULL');

COMMIT TRAN;

END TRY
BEGIN CATCH

IF @@TRANCOUNT > 0
BEGIN
    ROLLBACK TRAN;
END;
THROW

END CATCH
