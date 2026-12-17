using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace OnShop.Infrastructure.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class AddMailInbound : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<string>(
                name: "From",
                table: "MailMessages",
                type: "character varying(1000)",
                maxLength: 1000,
                nullable: false,
                defaultValue: "");

            migrationBuilder.CreateIndex(
                name: "IX_MailMessages_Direction_CreatedAt",
                table: "MailMessages",
                columns: new[] { "Direction", "CreatedAt" });
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropIndex(
                name: "IX_MailMessages_Direction_CreatedAt",
                table: "MailMessages");

            migrationBuilder.DropColumn(
                name: "From",
                table: "MailMessages");
        }
    }
}
