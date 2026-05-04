package emails

import (
	"errors"
	"net/http"
	"strconv"

	"github.com/go-chi/chi/v5"
	"github.com/jackc/pgx/v5"
	"github.com/shenith404/email-sandbox/internal/common"
)

const (
	defaultPerPage = 20
	maxPerPage     = 100
)

type Handler struct {
	repo Repository
}

func NewHandler(repo Repository) *Handler {
	return &Handler{repo: repo}
}

func (h *Handler) RegisterRoutes(r chi.Router) {
	r.Get("/projects/{project_id}/emails", h.ListEmails)
	r.Get("/projects/{project_id}/emails/{id}", h.GetEmail)
	r.Patch("/projects/{project_id}/emails/{id}/read", h.MarkRead)
	r.Delete("/projects/{project_id}/emails/{id}", h.DeleteEmail)
	r.Delete("/projects/{project_id}/emails", h.ClearInbox)
}

func (h *Handler) ListEmails(w http.ResponseWriter, r *http.Request) {
	projectID, err := parseIDParam(r, "project_id")
	if err != nil {
		common.BadRequest(w, err.Error())
		return
	}

	page, perPage, limit, offset, err := parsePagination(r)
	if err != nil {
		common.BadRequest(w, err.Error())
		return
	}

	items, err := h.repo.ListEmails(projectID, limit, offset)
	if err != nil {
		common.HandleError(w, err)
		return
	}

	total, err := h.repo.CountEmails(projectID)
	if err != nil {
		common.HandleError(w, err)
		return
	}

	resp := make([]*EmailResponse, 0, len(items))
	for _, item := range items {
		resp = append(resp, item.ToResponse())
	}

	meta := common.NewPaginationMeta(page, perPage, total)
	common.SuccessWithMeta(w, http.StatusOK, resp, meta)
}

func (h *Handler) GetEmail(w http.ResponseWriter, r *http.Request) {
	projectID, err := parseIDParam(r, "project_id")
	if err != nil {
		common.BadRequest(w, err.Error())
		return
	}

	id, err := parseIDParam(r, "id")
	if err != nil {
		common.BadRequest(w, err.Error())
		return
	}

	item, err := h.repo.GetEmail(projectID, id)
	if err != nil {
		if handleNotFound(w, err, "Email not found") {
			return
		}
		common.HandleError(w, err)
		return
	}

	common.OK(w, item.ToResponse())
}

func (h *Handler) MarkRead(w http.ResponseWriter, r *http.Request) {
	projectID, err := parseIDParam(r, "project_id")
	if err != nil {
		common.BadRequest(w, err.Error())
		return
	}

	id, err := parseIDParam(r, "id")
	if err != nil {
		common.BadRequest(w, err.Error())
		return
	}

	item, err := h.repo.GetEmail(projectID, id)
	if err != nil {
		if handleNotFound(w, err, "Email not found") {
			return
		}
		common.HandleError(w, err)
		return
	}

	if err := h.repo.MarkRead(id); err != nil {
		common.HandleError(w, err)
		return
	}

	item.IsRead = true
	common.OK(w, item.ToResponse())
}

func (h *Handler) DeleteEmail(w http.ResponseWriter, r *http.Request) {
	projectID, err := parseIDParam(r, "project_id")
	if err != nil {
		common.BadRequest(w, err.Error())
		return
	}

	id, err := parseIDParam(r, "id")
	if err != nil {
		common.BadRequest(w, err.Error())
		return
	}

	if err := h.repo.DeleteEmail(projectID, id); err != nil {
		common.HandleError(w, err)
		return
	}

	common.NoContent(w)
}

func (h *Handler) ClearInbox(w http.ResponseWriter, r *http.Request) {
	projectID, err := parseIDParam(r, "project_id")
	if err != nil {
		common.BadRequest(w, err.Error())
		return
	}

	if err := h.repo.ClearInbox(projectID); err != nil {
		common.HandleError(w, err)
		return
	}

	common.NoContent(w)
}

func parseIDParam(r *http.Request, param string) (int64, error) {
	value := chi.URLParam(r, param)
	if value == "" {
		return 0, errors.New("ID is required")
	}

	id, err := strconv.ParseInt(value, 10, 64)
	if err != nil || id <= 0 {
		return 0, errors.New("Invalid ID")
	}

	return id, nil
}

func parsePagination(r *http.Request) (int, int, int32, int32, error) {
	page := 1
	perPage := defaultPerPage

	if raw := r.URL.Query().Get("page"); raw != "" {
		value, err := strconv.Atoi(raw)
		if err != nil || value < 1 {
			return 0, 0, 0, 0, errors.New("page must be a positive integer")
		}
		page = value
	}

	if raw := r.URL.Query().Get("per_page"); raw != "" {
		value, err := strconv.Atoi(raw)
		if err != nil || value < 1 || value > maxPerPage {
			return 0, 0, 0, 0, errors.New("per_page must be between 1 and 100")
		}
		perPage = value
	}

	limit := int32(perPage)
	offset := int32((page - 1) * perPage)
	return page, perPage, limit, offset, nil
}

func handleNotFound(w http.ResponseWriter, err error, message string) bool {
	if errors.Is(err, pgx.ErrNoRows) {
		common.NotFound(w, message)
		return true
	}
	return false
}
