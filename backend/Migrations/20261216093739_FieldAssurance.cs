using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace InfraPulse.Migrations
{
    /// <inheritdoc />
    public partial class FieldAssurance : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<string>(
                name: "ResidentFeedback",
                table: "community_tickets",
                type: "nvarchar(500)",
                maxLength: 500,
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "ResponsibilityReview",
                table: "community_tickets",
                type: "nvarchar(120)",
                maxLength: 120,
                nullable: true);

            migrationBuilder.CreateTable(
                name: "capture_attempts",
                columns: table => new
                {
                    Id = table.Column<string>(type: "nvarchar(36)", maxLength: 36, nullable: false),
                    ActorId = table.Column<string>(type: "nvarchar(36)", nullable: false),
                    Operation = table.Column<string>(type: "nvarchar(450)", nullable: false),
                    Received = table.Column<DateTimeOffset>(type: "datetimeoffset", nullable: false),
                    Replay = table.Column<bool>(type: "bit", nullable: false),
                    CreatedAt = table.Column<DateTimeOffset>(type: "datetimeoffset", nullable: false),
                    Revision = table.Column<int>(type: "int", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_capture_attempts", x => x.Id);
                    table.ForeignKey(
                        name: "FK_capture_attempts_users_ActorId",
                        column: x => x.ActorId,
                        principalTable: "users",
                        principalColumn: "id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateIndex(
                name: "IX_capture_attempts_ActorId_Operation_Received",
                table: "capture_attempts",
                columns: new[] { "ActorId", "Operation", "Received" });
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "capture_attempts");

            migrationBuilder.DropColumn(
                name: "ResidentFeedback",
                table: "community_tickets");

            migrationBuilder.DropColumn(
                name: "ResponsibilityReview",
                table: "community_tickets");
        }
    }
}
