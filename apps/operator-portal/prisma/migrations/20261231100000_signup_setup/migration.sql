-- Sign-up asks who runs the fridge (business or nonprofit) and where, and how people get items.
-- Existing orgs become businesses that have already answered, so setup doesn't ask them again.
BEGIN TRY

BEGIN TRAN;

ALTER TABLE [dbo].[Org] ADD [freeEnabled] BIT NOT NULL CONSTRAINT [Org_freeEnabled_df] DEFAULT 0,
[kind] VARCHAR(12) NOT NULL CONSTRAINT [Org_kind_df] DEFAULT 'business',
[country] VARCHAR(2),
[modesChosenAt] DATETIME2;

EXEC('UPDATE [dbo].[Org] SET [modesChosenAt] = [createdAt]');

ALTER TABLE [dbo].[Kiosk] ADD [guestConsumerId] INT;

COMMIT TRAN;

END TRY
BEGIN CATCH

IF @@TRANCOUNT > 0
BEGIN
    ROLLBACK TRAN;
END;
THROW

END CATCH
