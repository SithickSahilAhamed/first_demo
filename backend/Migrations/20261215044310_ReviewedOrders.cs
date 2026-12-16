using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace InfraPulse.Migrations
{
    /// <inheritdoc />
    public partial class ReviewedOrders : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.CreateTable(
                name: "term_sources",
                columns: table => new
                {
                    Id = table.Column<string>(type: "nvarchar(36)", maxLength: 36, nullable: false),
                    ProjectId = table.Column<string>(type: "nvarchar(36)", nullable: false),
                    AwardId = table.Column<string>(type: "nvarchar(36)", nullable: false),
                    IssuerId = table.Column<string>(type: "nvarchar(36)", nullable: false),
                    VendorId = table.Column<string>(type: "nvarchar(36)", nullable: false),
                    DocumentId = table.Column<string>(type: "nvarchar(36)", nullable: false),
                    DrawingId = table.Column<string>(type: "nvarchar(36)", nullable: true),
                    AgreementVersionId = table.Column<string>(type: "nvarchar(36)", nullable: false),
                    AgreementId = table.Column<string>(type: "nvarchar(36)", nullable: false),
                    AuthorId = table.Column<string>(type: "nvarchar(36)", nullable: false),
                    PreviousId = table.Column<string>(type: "nvarchar(36)", nullable: true),
                    Edition = table.Column<int>(type: "int", nullable: false),
                    Kind = table.Column<string>(type: "nvarchar(max)", nullable: false),
                    Digest = table.Column<string>(type: "nvarchar(max)", nullable: false),
                    DrawingDigest = table.Column<string>(type: "nvarchar(max)", nullable: true),
                    Status = table.Column<string>(type: "nvarchar(max)", nullable: false),
                    Start = table.Column<DateOnly>(type: "date", nullable: false),
                    End = table.Column<DateOnly>(type: "date", nullable: false),
                    Parser = table.Column<string>(type: "nvarchar(max)", nullable: true),
                    Mapping = table.Column<string>(type: "nvarchar(max)", nullable: true),
                    Outcome = table.Column<string>(type: "nvarchar(max)", nullable: true),
                    ReviewerId = table.Column<string>(type: "nvarchar(36)", nullable: true),
                    ApprovalGrant = table.Column<string>(type: "nvarchar(36)", nullable: true),
                    ApprovalVersion = table.Column<int>(type: "int", nullable: false),
                    CreatedAt = table.Column<DateTimeOffset>(type: "datetimeoffset", nullable: false),
                    Revision = table.Column<int>(type: "int", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_term_sources", x => x.Id);
                    table.CheckConstraint("CK_term_sources", "[Start]<=[End] AND Edition>=1");
                    table.ForeignKey(
                        name: "FK_term_sources_access_grants_ApprovalGrant",
                        column: x => x.ApprovalGrant,
                        principalTable: "access_grants",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_term_sources_access_parties_IssuerId",
                        column: x => x.IssuerId,
                        principalTable: "access_parties",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_term_sources_award_records_AwardId",
                        column: x => x.AwardId,
                        principalTable: "award_records",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_term_sources_contract_documents_DocumentId",
                        column: x => x.DocumentId,
                        principalTable: "contract_documents",
                        principalColumn: "id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_term_sources_contract_documents_DrawingId",
                        column: x => x.DrawingId,
                        principalTable: "contract_documents",
                        principalColumn: "id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_term_sources_projects_ProjectId",
                        column: x => x.ProjectId,
                        principalTable: "projects",
                        principalColumn: "id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_term_sources_term_sources_PreviousId",
                        column: x => x.PreviousId,
                        principalTable: "term_sources",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_term_sources_users_AuthorId",
                        column: x => x.AuthorId,
                        principalTable: "users",
                        principalColumn: "id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_term_sources_users_ReviewerId",
                        column: x => x.ReviewerId,
                        principalTable: "users",
                        principalColumn: "id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_term_sources_vendor_agreement_versions_AgreementVersionId",
                        column: x => x.AgreementVersionId,
                        principalTable: "vendor_agreement_versions",
                        principalColumn: "id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_term_sources_vendor_agreements_AgreementId",
                        column: x => x.AgreementId,
                        principalTable: "vendor_agreements",
                        principalColumn: "id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_term_sources_vendors_VendorId",
                        column: x => x.VendorId,
                        principalTable: "vendors",
                        principalColumn: "id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateTable(
                name: "term_clauses",
                columns: table => new
                {
                    Id = table.Column<string>(type: "nvarchar(36)", maxLength: 36, nullable: false),
                    SourceId = table.Column<string>(type: "nvarchar(36)", nullable: false),
                    Page = table.Column<int>(type: "int", nullable: false),
                    Start = table.Column<int>(type: "int", nullable: false),
                    End = table.Column<int>(type: "int", nullable: false),
                    Passage = table.Column<string>(type: "nvarchar(max)", nullable: false),
                    Title = table.Column<string>(type: "nvarchar(max)", nullable: false),
                    Kind = table.Column<string>(type: "nvarchar(max)", nullable: false),
                    Unit = table.Column<string>(type: "nvarchar(max)", nullable: true),
                    Proposed = table.Column<string>(type: "nvarchar(max)", nullable: true),
                    Rate = table.Column<string>(type: "nvarchar(max)", nullable: true),
                    Tolerance = table.Column<string>(type: "nvarchar(max)", nullable: true),
                    Method = table.Column<string>(type: "nvarchar(max)", nullable: true),
                    Uncertainty = table.Column<string>(type: "nvarchar(max)", nullable: false),
                    Status = table.Column<string>(type: "nvarchar(max)", nullable: false),
                    Correction = table.Column<string>(type: "nvarchar(max)", nullable: true),
                    CreatedAt = table.Column<DateTimeOffset>(type: "datetimeoffset", nullable: false),
                    Revision = table.Column<int>(type: "int", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_term_clauses", x => x.Id);
                    table.CheckConstraint("CK_term_clauses", "[Start]>=0 AND [End]>[Start]");
                    table.ForeignKey(
                        name: "FK_term_clauses_term_sources_SourceId",
                        column: x => x.SourceId,
                        principalTable: "term_sources",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateTable(
                name: "work_orders",
                columns: table => new
                {
                    Id = table.Column<string>(type: "nvarchar(36)", maxLength: 36, nullable: false),
                    ProjectId = table.Column<string>(type: "nvarchar(36)", nullable: false),
                    PackageId = table.Column<string>(type: "nvarchar(36)", nullable: false),
                    AwardId = table.Column<string>(type: "nvarchar(36)", nullable: false),
                    BuyerId = table.Column<string>(type: "nvarchar(36)", nullable: false),
                    VendorId = table.Column<string>(type: "nvarchar(36)", nullable: false),
                    SourceId = table.Column<string>(type: "nvarchar(36)", nullable: false),
                    SegmentId = table.Column<string>(type: "nvarchar(36)", nullable: false),
                    ExtentId = table.Column<string>(type: "nvarchar(36)", nullable: false),
                    MapRevision = table.Column<int>(type: "int", nullable: false),
                    AuthorId = table.Column<string>(type: "nvarchar(36)", nullable: false),
                    IssuerId = table.Column<string>(type: "nvarchar(36)", nullable: true),
                    GrantId = table.Column<string>(type: "nvarchar(36)", nullable: true),
                    GrantVersion = table.Column<int>(type: "int", nullable: false),
                    Code = table.Column<string>(type: "nvarchar(64)", maxLength: 64, nullable: false),
                    Edition = table.Column<int>(type: "int", nullable: false),
                    PreviousId = table.Column<string>(type: "nvarchar(36)", nullable: true),
                    Scope = table.Column<string>(type: "nvarchar(max)", nullable: false),
                    Activity = table.Column<string>(type: "nvarchar(max)", nullable: false),
                    Start = table.Column<DateOnly>(type: "date", nullable: false),
                    End = table.Column<DateOnly>(type: "date", nullable: false),
                    Pricing = table.Column<string>(type: "nvarchar(max)", nullable: false),
                    Currency = table.Column<string>(type: "nvarchar(max)", nullable: false),
                    Status = table.Column<string>(type: "nvarchar(max)", nullable: false),
                    Snapshot = table.Column<string>(type: "nvarchar(max)", nullable: true),
                    Total = table.Column<decimal>(type: "decimal(19,4)", precision: 19, scale: 4, nullable: false),
                    CommitmentId = table.Column<string>(type: "nvarchar(36)", nullable: true),
                    CreatedAt = table.Column<DateTimeOffset>(type: "datetimeoffset", nullable: false),
                    Revision = table.Column<int>(type: "int", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_work_orders", x => x.Id);
                    table.CheckConstraint("CK_work_orders", "[Start]<=[End] AND Edition>=1 AND Total>=0");
                    table.ForeignKey(
                        name: "FK_work_orders_access_grants_GrantId",
                        column: x => x.GrantId,
                        principalTable: "access_grants",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_work_orders_access_parties_BuyerId",
                        column: x => x.BuyerId,
                        principalTable: "access_parties",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_work_orders_award_records_AwardId",
                        column: x => x.AwardId,
                        principalTable: "award_records",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_work_orders_budget_entries_CommitmentId",
                        column: x => x.CommitmentId,
                        principalTable: "budget_entries",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_work_orders_extent_revisions_ExtentId",
                        column: x => x.ExtentId,
                        principalTable: "extent_revisions",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_work_orders_extent_segments_SegmentId",
                        column: x => x.SegmentId,
                        principalTable: "extent_segments",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_work_orders_project_packages_PackageId",
                        column: x => x.PackageId,
                        principalTable: "project_packages",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_work_orders_projects_ProjectId",
                        column: x => x.ProjectId,
                        principalTable: "projects",
                        principalColumn: "id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_work_orders_term_sources_SourceId",
                        column: x => x.SourceId,
                        principalTable: "term_sources",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_work_orders_users_AuthorId",
                        column: x => x.AuthorId,
                        principalTable: "users",
                        principalColumn: "id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_work_orders_users_IssuerId",
                        column: x => x.IssuerId,
                        principalTable: "users",
                        principalColumn: "id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_work_orders_vendors_VendorId",
                        column: x => x.VendorId,
                        principalTable: "vendors",
                        principalColumn: "id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_work_orders_work_orders_PreviousId",
                        column: x => x.PreviousId,
                        principalTable: "work_orders",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateTable(
                name: "clause_reviews",
                columns: table => new
                {
                    Id = table.Column<string>(type: "nvarchar(36)", maxLength: 36, nullable: false),
                    SourceId = table.Column<string>(type: "nvarchar(36)", nullable: false),
                    ClauseId = table.Column<string>(type: "nvarchar(36)", nullable: true),
                    ReviewerId = table.Column<string>(type: "nvarchar(36)", nullable: false),
                    GrantId = table.Column<string>(type: "nvarchar(36)", nullable: false),
                    Decision = table.Column<string>(type: "nvarchar(max)", nullable: false),
                    Reason = table.Column<string>(type: "nvarchar(max)", nullable: false),
                    Evidence = table.Column<string>(type: "nvarchar(max)", nullable: true),
                    Edition = table.Column<int>(type: "int", nullable: false),
                    CreatedAt = table.Column<DateTimeOffset>(type: "datetimeoffset", nullable: false),
                    Revision = table.Column<int>(type: "int", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_clause_reviews", x => x.Id);
                    table.ForeignKey(
                        name: "FK_clause_reviews_access_grants_GrantId",
                        column: x => x.GrantId,
                        principalTable: "access_grants",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_clause_reviews_term_clauses_ClauseId",
                        column: x => x.ClauseId,
                        principalTable: "term_clauses",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_clause_reviews_term_sources_SourceId",
                        column: x => x.SourceId,
                        principalTable: "term_sources",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_clause_reviews_users_ReviewerId",
                        column: x => x.ReviewerId,
                        principalTable: "users",
                        principalColumn: "id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateTable(
                name: "boq_lines",
                columns: table => new
                {
                    Id = table.Column<string>(type: "nvarchar(36)", maxLength: 36, nullable: false),
                    OrderId = table.Column<string>(type: "nvarchar(36)", nullable: false),
                    Ref = table.Column<string>(type: "nvarchar(64)", maxLength: 64, nullable: false),
                    Description = table.Column<string>(type: "nvarchar(max)", nullable: false),
                    Unit = table.Column<string>(type: "nvarchar(max)", nullable: false),
                    Quantity = table.Column<decimal>(type: "decimal(19,6)", precision: 19, scale: 6, nullable: false),
                    Rate = table.Column<decimal>(type: "decimal(19,4)", precision: 19, scale: 4, nullable: false),
                    Currency = table.Column<string>(type: "nvarchar(max)", nullable: false),
                    Method = table.Column<string>(type: "nvarchar(max)", nullable: false),
                    Tolerance = table.Column<decimal>(type: "decimal(19,6)", precision: 19, scale: 6, nullable: false),
                    ClauseId = table.Column<string>(type: "nvarchar(36)", nullable: false),
                    MilestoneId = table.Column<string>(type: "nvarchar(36)", nullable: false),
                    Amount = table.Column<decimal>(type: "decimal(19,4)", precision: 19, scale: 4, nullable: false),
                    CreatedAt = table.Column<DateTimeOffset>(type: "datetimeoffset", nullable: false),
                    Revision = table.Column<int>(type: "int", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_boq_lines", x => x.Id);
                    table.CheckConstraint("CK_boq_lines", "Quantity>0 AND Rate>=0 AND Tolerance>=0");
                    table.ForeignKey(
                        name: "FK_boq_lines_measured_stages_MilestoneId",
                        column: x => x.MilestoneId,
                        principalTable: "measured_stages",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_boq_lines_term_clauses_ClauseId",
                        column: x => x.ClauseId,
                        principalTable: "term_clauses",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_boq_lines_work_orders_OrderId",
                        column: x => x.OrderId,
                        principalTable: "work_orders",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateTable(
                name: "order_links",
                columns: table => new
                {
                    Id = table.Column<string>(type: "nvarchar(36)", maxLength: 36, nullable: false),
                    OrderId = table.Column<string>(type: "nvarchar(36)", nullable: false),
                    AssignmentId = table.Column<string>(type: "nvarchar(36)", nullable: false),
                    CreatedAt = table.Column<DateTimeOffset>(type: "datetimeoffset", nullable: false),
                    Revision = table.Column<int>(type: "int", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_order_links", x => x.Id);
                    table.ForeignKey(
                        name: "FK_order_links_work_assignments_AssignmentId",
                        column: x => x.AssignmentId,
                        principalTable: "work_assignments",
                        principalColumn: "id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_order_links_work_orders_OrderId",
                        column: x => x.OrderId,
                        principalTable: "work_orders",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateTable(
                name: "order_replies",
                columns: table => new
                {
                    Id = table.Column<string>(type: "nvarchar(36)", maxLength: 36, nullable: false),
                    OrderId = table.Column<string>(type: "nvarchar(36)", nullable: false),
                    ActorId = table.Column<string>(type: "nvarchar(36)", nullable: false),
                    GrantId = table.Column<string>(type: "nvarchar(36)", nullable: false),
                    GrantVersion = table.Column<int>(type: "int", nullable: false),
                    Decision = table.Column<string>(type: "nvarchar(32)", maxLength: 32, nullable: false),
                    Reason = table.Column<string>(type: "nvarchar(max)", nullable: false),
                    Edition = table.Column<int>(type: "int", nullable: false),
                    CreatedAt = table.Column<DateTimeOffset>(type: "datetimeoffset", nullable: false),
                    Revision = table.Column<int>(type: "int", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_order_replies", x => x.Id);
                    table.ForeignKey(
                        name: "FK_order_replies_access_grants_GrantId",
                        column: x => x.GrantId,
                        principalTable: "access_grants",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_order_replies_users_ActorId",
                        column: x => x.ActorId,
                        principalTable: "users",
                        principalColumn: "id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_order_replies_work_orders_OrderId",
                        column: x => x.OrderId,
                        principalTable: "work_orders",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateTable(
                name: "plan_approvals",
                columns: table => new
                {
                    Id = table.Column<string>(type: "nvarchar(36)", maxLength: 36, nullable: false),
                    OrderId = table.Column<string>(type: "nvarchar(36)", nullable: false),
                    EngineerId = table.Column<string>(type: "nvarchar(36)", nullable: false),
                    GrantId = table.Column<string>(type: "nvarchar(36)", nullable: false),
                    GrantVersion = table.Column<int>(type: "int", nullable: false),
                    Digest = table.Column<string>(type: "nvarchar(max)", nullable: false),
                    Reason = table.Column<string>(type: "nvarchar(max)", nullable: false),
                    Decision = table.Column<string>(type: "nvarchar(max)", nullable: false),
                    CreatedAt = table.Column<DateTimeOffset>(type: "datetimeoffset", nullable: false),
                    Revision = table.Column<int>(type: "int", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_plan_approvals", x => x.Id);
                    table.ForeignKey(
                        name: "FK_plan_approvals_access_grants_GrantId",
                        column: x => x.GrantId,
                        principalTable: "access_grants",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_plan_approvals_users_EngineerId",
                        column: x => x.EngineerId,
                        principalTable: "users",
                        principalColumn: "id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_plan_approvals_work_orders_OrderId",
                        column: x => x.OrderId,
                        principalTable: "work_orders",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateTable(
                name: "specialist_scopes",
                columns: table => new
                {
                    Id = table.Column<string>(type: "nvarchar(36)", maxLength: 36, nullable: false),
                    OrderId = table.Column<string>(type: "nvarchar(36)", nullable: false),
                    ParentId = table.Column<string>(type: "nvarchar(36)", nullable: false),
                    ChildId = table.Column<string>(type: "nvarchar(36)", nullable: false),
                    QualificationId = table.Column<string>(type: "nvarchar(36)", nullable: false),
                    ActorId = table.Column<string>(type: "nvarchar(36)", nullable: false),
                    Start = table.Column<DateTimeOffset>(type: "datetimeoffset", nullable: false),
                    End = table.Column<DateTimeOffset>(type: "datetimeoffset", nullable: false),
                    Work = table.Column<string>(type: "nvarchar(max)", nullable: false),
                    SegmentId = table.Column<string>(type: "nvarchar(36)", nullable: false),
                    Amount = table.Column<decimal>(type: "decimal(19,4)", precision: 19, scale: 4, nullable: false),
                    CreatedAt = table.Column<DateTimeOffset>(type: "datetimeoffset", nullable: false),
                    Revision = table.Column<int>(type: "int", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_specialist_scopes", x => x.Id);
                    table.CheckConstraint("CK_specialist_scopes", "Amount>0 AND [Start]<[End]");
                    table.ForeignKey(
                        name: "FK_specialist_scopes_access_parties_ChildId",
                        column: x => x.ChildId,
                        principalTable: "access_parties",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_specialist_scopes_access_parties_ParentId",
                        column: x => x.ParentId,
                        principalTable: "access_parties",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_specialist_scopes_extent_segments_SegmentId",
                        column: x => x.SegmentId,
                        principalTable: "extent_segments",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_specialist_scopes_party_qualifications_QualificationId",
                        column: x => x.QualificationId,
                        principalTable: "party_qualifications",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_specialist_scopes_users_ActorId",
                        column: x => x.ActorId,
                        principalTable: "users",
                        principalColumn: "id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_specialist_scopes_work_orders_OrderId",
                        column: x => x.OrderId,
                        principalTable: "work_orders",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateTable(
                name: "stage_plans",
                columns: table => new
                {
                    Id = table.Column<string>(type: "nvarchar(36)", maxLength: 36, nullable: false),
                    OrderId = table.Column<string>(type: "nvarchar(36)", nullable: false),
                    Sequence = table.Column<int>(type: "int", nullable: false),
                    Activity = table.Column<string>(type: "nvarchar(max)", nullable: false),
                    Views = table.Column<string>(type: "nvarchar(max)", nullable: false),
                    Check = table.Column<string>(type: "nvarchar(max)", nullable: false),
                    Method = table.Column<string>(type: "nvarchar(max)", nullable: true),
                    Minimum = table.Column<decimal>(type: "decimal(19,6)", precision: 19, scale: 6, nullable: true),
                    Maximum = table.Column<decimal>(type: "decimal(19,6)", precision: 19, scale: 6, nullable: true),
                    Unit = table.Column<string>(type: "nvarchar(max)", nullable: true),
                    Sampling = table.Column<string>(type: "nvarchar(max)", nullable: true),
                    Lab = table.Column<string>(type: "nvarchar(max)", nullable: true),
                    Witness = table.Column<string>(type: "nvarchar(max)", nullable: true),
                    EngineerId = table.Column<string>(type: "nvarchar(36)", nullable: false),
                    Predecessor = table.Column<int>(type: "int", nullable: true),
                    Conceal = table.Column<bool>(type: "bit", nullable: false),
                    Correction = table.Column<string>(type: "nvarchar(max)", nullable: false),
                    MilestoneId = table.Column<string>(type: "nvarchar(36)", nullable: false),
                    NotApplicable = table.Column<string>(type: "nvarchar(max)", nullable: true),
                    CreatedAt = table.Column<DateTimeOffset>(type: "datetimeoffset", nullable: false),
                    Revision = table.Column<int>(type: "int", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_stage_plans", x => x.Id);
                    table.CheckConstraint("CK_stage_plans", "Sequence>0");
                    table.ForeignKey(
                        name: "FK_stage_plans_measured_stages_MilestoneId",
                        column: x => x.MilestoneId,
                        principalTable: "measured_stages",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_stage_plans_users_EngineerId",
                        column: x => x.EngineerId,
                        principalTable: "users",
                        principalColumn: "id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_stage_plans_work_orders_OrderId",
                        column: x => x.OrderId,
                        principalTable: "work_orders",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateTable(
                name: "impact_holds",
                columns: table => new
                {
                    Id = table.Column<string>(type: "nvarchar(36)", maxLength: 36, nullable: false),
                    ReviewId = table.Column<string>(type: "nvarchar(36)", nullable: false),
                    OrderId = table.Column<string>(type: "nvarchar(36)", nullable: false),
                    Kind = table.Column<string>(type: "nvarchar(36)", maxLength: 36, nullable: false),
                    Target = table.Column<string>(type: "nvarchar(36)", maxLength: 36, nullable: false),
                    Owner = table.Column<string>(type: "nvarchar(max)", nullable: false),
                    ConfirmedBy = table.Column<string>(type: "nvarchar(36)", nullable: true),
                    Reason = table.Column<string>(type: "nvarchar(max)", nullable: true),
                    CreatedAt = table.Column<DateTimeOffset>(type: "datetimeoffset", nullable: false),
                    Revision = table.Column<int>(type: "int", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_impact_holds", x => x.Id);
                    table.ForeignKey(
                        name: "FK_impact_holds_clause_reviews_ReviewId",
                        column: x => x.ReviewId,
                        principalTable: "clause_reviews",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_impact_holds_users_ConfirmedBy",
                        column: x => x.ConfirmedBy,
                        principalTable: "users",
                        principalColumn: "id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_impact_holds_work_orders_OrderId",
                        column: x => x.OrderId,
                        principalTable: "work_orders",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateTable(
                name: "order_milestones",
                columns: table => new
                {
                    Id = table.Column<string>(type: "nvarchar(36)", maxLength: 36, nullable: false),
                    OrderId = table.Column<string>(type: "nvarchar(36)", nullable: false),
                    MilestoneId = table.Column<string>(type: "nvarchar(36)", nullable: false),
                    ApprovalId = table.Column<string>(type: "nvarchar(36)", nullable: false),
                    CreatedAt = table.Column<DateTimeOffset>(type: "datetimeoffset", nullable: false),
                    Revision = table.Column<int>(type: "int", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_order_milestones", x => x.Id);
                    table.ForeignKey(
                        name: "FK_order_milestones_measured_stages_MilestoneId",
                        column: x => x.MilestoneId,
                        principalTable: "measured_stages",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_order_milestones_plan_approvals_ApprovalId",
                        column: x => x.ApprovalId,
                        principalTable: "plan_approvals",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_order_milestones_work_orders_OrderId",
                        column: x => x.OrderId,
                        principalTable: "work_orders",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateIndex(
                name: "IX_boq_lines_ClauseId",
                table: "boq_lines",
                column: "ClauseId");

            migrationBuilder.CreateIndex(
                name: "IX_boq_lines_MilestoneId",
                table: "boq_lines",
                column: "MilestoneId");

            migrationBuilder.CreateIndex(
                name: "IX_boq_lines_OrderId_Ref",
                table: "boq_lines",
                columns: new[] { "OrderId", "Ref" },
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_clause_reviews_ClauseId",
                table: "clause_reviews",
                column: "ClauseId");

            migrationBuilder.CreateIndex(
                name: "IX_clause_reviews_GrantId",
                table: "clause_reviews",
                column: "GrantId");

            migrationBuilder.CreateIndex(
                name: "IX_clause_reviews_ReviewerId",
                table: "clause_reviews",
                column: "ReviewerId");

            migrationBuilder.CreateIndex(
                name: "IX_clause_reviews_SourceId_Edition",
                table: "clause_reviews",
                columns: new[] { "SourceId", "Edition" },
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_impact_holds_ConfirmedBy",
                table: "impact_holds",
                column: "ConfirmedBy");

            migrationBuilder.CreateIndex(
                name: "IX_impact_holds_OrderId",
                table: "impact_holds",
                column: "OrderId");

            migrationBuilder.CreateIndex(
                name: "IX_impact_holds_ReviewId_OrderId_Kind_Target",
                table: "impact_holds",
                columns: new[] { "ReviewId", "OrderId", "Kind", "Target" },
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_order_links_AssignmentId",
                table: "order_links",
                column: "AssignmentId");

            migrationBuilder.CreateIndex(
                name: "IX_order_links_OrderId_AssignmentId",
                table: "order_links",
                columns: new[] { "OrderId", "AssignmentId" },
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_order_milestones_ApprovalId",
                table: "order_milestones",
                column: "ApprovalId");

            migrationBuilder.CreateIndex(
                name: "IX_order_milestones_MilestoneId",
                table: "order_milestones",
                column: "MilestoneId");

            migrationBuilder.CreateIndex(
                name: "IX_order_milestones_OrderId_MilestoneId",
                table: "order_milestones",
                columns: new[] { "OrderId", "MilestoneId" },
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_order_replies_ActorId",
                table: "order_replies",
                column: "ActorId");

            migrationBuilder.CreateIndex(
                name: "IX_order_replies_GrantId",
                table: "order_replies",
                column: "GrantId");

            migrationBuilder.CreateIndex(
                name: "IX_order_replies_OrderId_Edition",
                table: "order_replies",
                columns: new[] { "OrderId", "Edition" },
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_plan_approvals_EngineerId",
                table: "plan_approvals",
                column: "EngineerId");

            migrationBuilder.CreateIndex(
                name: "IX_plan_approvals_GrantId",
                table: "plan_approvals",
                column: "GrantId");

            migrationBuilder.CreateIndex(
                name: "IX_plan_approvals_OrderId",
                table: "plan_approvals",
                column: "OrderId",
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_specialist_scopes_ActorId",
                table: "specialist_scopes",
                column: "ActorId");

            migrationBuilder.CreateIndex(
                name: "IX_specialist_scopes_ChildId",
                table: "specialist_scopes",
                column: "ChildId");

            migrationBuilder.CreateIndex(
                name: "IX_specialist_scopes_OrderId_ChildId_SegmentId",
                table: "specialist_scopes",
                columns: new[] { "OrderId", "ChildId", "SegmentId" },
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_specialist_scopes_ParentId",
                table: "specialist_scopes",
                column: "ParentId");

            migrationBuilder.CreateIndex(
                name: "IX_specialist_scopes_QualificationId",
                table: "specialist_scopes",
                column: "QualificationId");

            migrationBuilder.CreateIndex(
                name: "IX_specialist_scopes_SegmentId",
                table: "specialist_scopes",
                column: "SegmentId");

            migrationBuilder.CreateIndex(
                name: "IX_stage_plans_EngineerId",
                table: "stage_plans",
                column: "EngineerId");

            migrationBuilder.CreateIndex(
                name: "IX_stage_plans_MilestoneId",
                table: "stage_plans",
                column: "MilestoneId");

            migrationBuilder.CreateIndex(
                name: "IX_stage_plans_OrderId_Sequence",
                table: "stage_plans",
                columns: new[] { "OrderId", "Sequence" },
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_term_clauses_SourceId_Start_End",
                table: "term_clauses",
                columns: new[] { "SourceId", "Start", "End" },
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_term_sources_AgreementId",
                table: "term_sources",
                column: "AgreementId");

            migrationBuilder.CreateIndex(
                name: "IX_term_sources_AgreementVersionId",
                table: "term_sources",
                column: "AgreementVersionId",
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_term_sources_ApprovalGrant",
                table: "term_sources",
                column: "ApprovalGrant");

            migrationBuilder.CreateIndex(
                name: "IX_term_sources_AuthorId",
                table: "term_sources",
                column: "AuthorId");

            migrationBuilder.CreateIndex(
                name: "IX_term_sources_AwardId_Edition",
                table: "term_sources",
                columns: new[] { "AwardId", "Edition" },
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_term_sources_DocumentId",
                table: "term_sources",
                column: "DocumentId",
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_term_sources_DrawingId",
                table: "term_sources",
                column: "DrawingId");

            migrationBuilder.CreateIndex(
                name: "IX_term_sources_IssuerId",
                table: "term_sources",
                column: "IssuerId");

            migrationBuilder.CreateIndex(
                name: "IX_term_sources_PreviousId",
                table: "term_sources",
                column: "PreviousId");

            migrationBuilder.CreateIndex(
                name: "IX_term_sources_ProjectId_VendorId",
                table: "term_sources",
                columns: new[] { "ProjectId", "VendorId" });

            migrationBuilder.CreateIndex(
                name: "IX_term_sources_ReviewerId",
                table: "term_sources",
                column: "ReviewerId");

            migrationBuilder.CreateIndex(
                name: "IX_term_sources_VendorId",
                table: "term_sources",
                column: "VendorId");

            migrationBuilder.CreateIndex(
                name: "IX_work_orders_AuthorId",
                table: "work_orders",
                column: "AuthorId");

            migrationBuilder.CreateIndex(
                name: "IX_work_orders_AwardId",
                table: "work_orders",
                column: "AwardId");

            migrationBuilder.CreateIndex(
                name: "IX_work_orders_BuyerId",
                table: "work_orders",
                column: "BuyerId");

            migrationBuilder.CreateIndex(
                name: "IX_work_orders_CommitmentId",
                table: "work_orders",
                column: "CommitmentId");

            migrationBuilder.CreateIndex(
                name: "IX_work_orders_ExtentId",
                table: "work_orders",
                column: "ExtentId");

            migrationBuilder.CreateIndex(
                name: "IX_work_orders_GrantId",
                table: "work_orders",
                column: "GrantId");

            migrationBuilder.CreateIndex(
                name: "IX_work_orders_IssuerId",
                table: "work_orders",
                column: "IssuerId");

            migrationBuilder.CreateIndex(
                name: "IX_work_orders_PackageId",
                table: "work_orders",
                column: "PackageId");

            migrationBuilder.CreateIndex(
                name: "IX_work_orders_PreviousId",
                table: "work_orders",
                column: "PreviousId",
                unique: true,
                filter: "[PreviousId] IS NOT NULL");

            migrationBuilder.CreateIndex(
                name: "IX_work_orders_ProjectId_Code_Edition",
                table: "work_orders",
                columns: new[] { "ProjectId", "Code", "Edition" },
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_work_orders_ProjectId_VendorId",
                table: "work_orders",
                columns: new[] { "ProjectId", "VendorId" });

            migrationBuilder.CreateIndex(
                name: "IX_work_orders_SegmentId",
                table: "work_orders",
                column: "SegmentId");

            migrationBuilder.CreateIndex(
                name: "IX_work_orders_SourceId",
                table: "work_orders",
                column: "SourceId");

            migrationBuilder.CreateIndex(
                name: "IX_work_orders_VendorId",
                table: "work_orders",
                column: "VendorId");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "boq_lines");

            migrationBuilder.DropTable(
                name: "impact_holds");

            migrationBuilder.DropTable(
                name: "order_links");

            migrationBuilder.DropTable(
                name: "order_milestones");

            migrationBuilder.DropTable(
                name: "order_replies");

            migrationBuilder.DropTable(
                name: "specialist_scopes");

            migrationBuilder.DropTable(
                name: "stage_plans");

            migrationBuilder.DropTable(
                name: "clause_reviews");

            migrationBuilder.DropTable(
                name: "plan_approvals");

            migrationBuilder.DropTable(
                name: "term_clauses");

            migrationBuilder.DropTable(
                name: "work_orders");

            migrationBuilder.DropTable(
                name: "term_sources");
        }
    }
}
