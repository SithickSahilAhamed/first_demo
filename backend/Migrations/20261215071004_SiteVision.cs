using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace InfraPulse.Migrations
{
    /// <inheritdoc />
    public partial class SiteVision : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.CreateTable(
                name: "site_photos",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    ItemId = table.Column<string>(type: "nvarchar(36)", nullable: false),
                    AuthorId = table.Column<string>(type: "nvarchar(36)", nullable: false),
                    AssignmentId = table.Column<string>(type: "nvarchar(36)", nullable: false),
                    MapDigest = table.Column<string>(type: "nvarchar(max)", nullable: false),
                    ItemVersion = table.Column<int>(type: "int", nullable: false),
                    Stage = table.Column<string>(type: "nvarchar(8)", maxLength: 8, nullable: false),
                    Revision = table.Column<int>(type: "int", nullable: false),
                    Submitted = table.Column<DateTimeOffset>(type: "datetimeoffset", nullable: false),
                    Sha256 = table.Column<string>(type: "nvarchar(64)", maxLength: 64, nullable: false),
                    PerceptualHash = table.Column<string>(type: "nvarchar(16)", maxLength: 16, nullable: false),
                    Original = table.Column<byte[]>(type: "varbinary(max)", nullable: false),
                    MediaType = table.Column<string>(type: "nvarchar(max)", nullable: false),
                    Analysis = table.Column<string>(type: "nvarchar(max)", nullable: false),
                    NeedsRetake = table.Column<bool>(type: "bit", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_site_photos", x => x.Id);
                    table.ForeignKey(
                        name: "FK_site_photos_dispatch_items_ItemId",
                        column: x => x.ItemId,
                        principalTable: "dispatch_items",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_site_photos_users_AuthorId",
                        column: x => x.AuthorId,
                        principalTable: "users",
                        principalColumn: "id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_site_photos_work_assignments_AssignmentId",
                        column: x => x.AssignmentId,
                        principalTable: "work_assignments",
                        principalColumn: "id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateTable(
                name: "site_photo_reviews",
                columns: table => new
                {
                    PhotoId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    InspectorId = table.Column<string>(type: "nvarchar(36)", nullable: false),
                    Reviewed = table.Column<DateTimeOffset>(type: "datetimeoffset", nullable: false),
                    Decision = table.Column<string>(type: "nvarchar(12)", maxLength: 12, nullable: false),
                    Comment = table.Column<string>(type: "nvarchar(500)", maxLength: 500, nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_site_photo_reviews", x => x.PhotoId);
                    table.ForeignKey(
                        name: "FK_site_photo_reviews_site_photos_PhotoId",
                        column: x => x.PhotoId,
                        principalTable: "site_photos",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_site_photo_reviews_users_InspectorId",
                        column: x => x.InspectorId,
                        principalTable: "users",
                        principalColumn: "id",
                        onDelete: ReferentialAction.Restrict);
                });

            foreach (var table in new[] { "site_photos", "site_photo_reviews" })
                migrationBuilder.Sql($"CREATE TRIGGER [lock_{table}] ON [{table}] INSTEAD OF UPDATE, DELETE AS BEGIN THROW 51002, 'Site evidence is append-only', 1; END");

            migrationBuilder.CreateIndex(
                name: "IX_site_photo_reviews_InspectorId",
                table: "site_photo_reviews",
                column: "InspectorId");

            migrationBuilder.CreateIndex(
                name: "IX_site_photos_AssignmentId",
                table: "site_photos",
                column: "AssignmentId");

            migrationBuilder.CreateIndex(
                name: "IX_site_photos_AuthorId",
                table: "site_photos",
                column: "AuthorId");

            migrationBuilder.CreateIndex(
                name: "IX_site_photos_ItemId_Stage_Revision",
                table: "site_photos",
                columns: new[] { "ItemId", "Stage", "Revision" },
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_site_photos_Sha256",
                table: "site_photos",
                column: "Sha256",
                unique: true);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "site_photo_reviews");

            migrationBuilder.DropTable(
                name: "site_photos");
        }
    }
}
