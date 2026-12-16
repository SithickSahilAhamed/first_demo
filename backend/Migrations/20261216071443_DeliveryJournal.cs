using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace InfraPulse.Migrations
{
    /// <inheritdoc />
    public partial class DeliveryJournal : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<bool>(name:"Withdrawn",table:"stage_gates",type:"bit",nullable:true);
            migrationBuilder.CreateTable(
                name: "delivery_journal",
                columns: table => new
                {
                    Id = table.Column<string>(type: "nvarchar(36)", maxLength: 36, nullable: false),
                    ItemId = table.Column<string>(type: "nvarchar(36)", nullable: false),
                    ActorId = table.Column<string>(type: "nvarchar(36)", nullable: false),
                    GrantId = table.Column<string>(type: "nvarchar(36)", nullable: false),
                    GrantRevision = table.Column<int>(type: "int", nullable: false),
                    PreviousId = table.Column<string>(type: "nvarchar(36)", nullable: true),
                    PhotoId = table.Column<Guid>(type: "uniqueidentifier", nullable: true),
                    Kind = table.Column<string>(type: "nvarchar(36)", maxLength: 36, nullable: false),
                    UniqueKey = table.Column<string>(type: "nvarchar(180)", maxLength: 180, nullable: true),
                    Reference = table.Column<string>(type: "nvarchar(120)", maxLength: 120, nullable: true),
                    Reason = table.Column<string>(type: "nvarchar(max)", nullable: false),
                    Details = table.Column<string>(type: "nvarchar(max)", nullable: false),
                    At = table.Column<DateTimeOffset>(type: "datetimeoffset", nullable: false),
                    Quantity = table.Column<decimal>(type: "decimal(19,6)", precision: 19, scale: 6, nullable: true),
                    Amount = table.Column<decimal>(type: "decimal(19,4)", precision: 19, scale: 4, nullable: true),
                    CreatedAt = table.Column<DateTimeOffset>(type: "datetimeoffset", nullable: false),
                    Revision = table.Column<int>(type: "int", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_delivery_journal", x => x.Id);
                    table.CheckConstraint("CK_delivery_revision", "Revision>0 AND ISJSON(Details)=1 AND GrantRevision>0");
                    table.ForeignKey(
                        name: "FK_delivery_journal_access_grants_GrantId",
                        column: x => x.GrantId,
                        principalTable: "access_grants",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_delivery_journal_delivery_journal_PreviousId",
                        column: x => x.PreviousId,
                        principalTable: "delivery_journal",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_delivery_journal_execution_bindings_ItemId",
                        column: x => x.ItemId,
                        principalTable: "execution_bindings",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_delivery_journal_site_photos_PhotoId",
                        column: x => x.PhotoId,
                        principalTable: "site_photos",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_delivery_journal_users_ActorId",
                        column: x => x.ActorId,
                        principalTable: "users",
                        principalColumn: "id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateTable(
                name: "community_tickets",
                columns: table => new
                {
                    Id = table.Column<string>(type: "nvarchar(36)", maxLength: 36, nullable: false),
                    PublicationId = table.Column<string>(type: "nvarchar(36)", nullable: false),
                    LookupHash = table.Column<string>(type: "nvarchar(64)", maxLength: 64, nullable: false),
                    Description = table.Column<string>(type: "nvarchar(500)", maxLength: 500, nullable: false),
                    Status = table.Column<string>(type: "nvarchar(max)", nullable: false),
                    Longitude = table.Column<double>(type: "float", nullable: false),
                    Latitude = table.Column<double>(type: "float", nullable: false),
                    CreatedAt = table.Column<DateTimeOffset>(type: "datetimeoffset", nullable: false),
                    Revision = table.Column<int>(type: "int", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_community_tickets", x => x.Id);
                    table.CheckConstraint("CK_ticket_coordinates", "Longitude BETWEEN -180 AND 180 AND Latitude BETWEEN -90 AND 90");
                    table.ForeignKey(
                        name: "FK_community_tickets_delivery_journal_PublicationId",
                        column: x => x.PublicationId,
                        principalTable: "delivery_journal",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateIndex(
                name: "IX_community_tickets_LookupHash",
                table: "community_tickets",
                column: "LookupHash",
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_community_tickets_PublicationId",
                table: "community_tickets",
                column: "PublicationId");

            migrationBuilder.CreateIndex(
                name: "IX_delivery_journal_ActorId",
                table: "delivery_journal",
                column: "ActorId");

            migrationBuilder.CreateIndex(
                name: "IX_delivery_journal_GrantId",
                table: "delivery_journal",
                column: "GrantId");

            migrationBuilder.CreateIndex(
                name: "IX_delivery_journal_ItemId_Revision",
                table: "delivery_journal",
                columns: new[] { "ItemId", "Revision" },
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_delivery_journal_Kind_ItemId_At",
                table: "delivery_journal",
                columns: new[] { "Kind", "ItemId", "At" });

            migrationBuilder.CreateIndex(
                name: "IX_delivery_journal_PhotoId",
                table: "delivery_journal",
                column: "PhotoId");

            migrationBuilder.CreateIndex(
                name: "IX_delivery_journal_PreviousId",
                table: "delivery_journal",
                column: "PreviousId");

            migrationBuilder.CreateIndex(
                name: "IX_delivery_journal_UniqueKey",
                table: "delivery_journal",
                column: "UniqueKey",
                unique: true,
                filter: "[UniqueKey] IS NOT NULL");
            migrationBuilder.Sql("CREATE TRIGGER lock_delivery ON delivery_journal INSTEAD OF UPDATE, DELETE AS BEGIN THROW 51002, 'Decisions are append only', 1; END");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropColumn(name:"Withdrawn",table:"stage_gates");
            migrationBuilder.DropTable(
                name: "community_tickets");

            migrationBuilder.DropTable(
                name: "delivery_journal");
        }
    }
}
