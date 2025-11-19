<%@ page contentType="text/html;charset=UTF-8" %>
<%@ taglib prefix="c" uri="http://java.sun.com/jsp/jstl/core" %>
<%@ taglib prefix="form" uri="http://www.springframework.org/tags/form" %>
<%@ taglib prefix="t" tagdir="/WEB-INF/tags/" %>

<t:layout>
    <h2 class="mb-4">
        <i class="fas fa-user"></i>
        <c:choose>
            <c:when test="${author.id == null}">Add New Author</c:when>
            <c:otherwise>Edit Author</c:otherwise>
        </c:choose>
    </h2>

    <div class="card shadow">
        <div class="card-body">
            <c:url value="/authors/save" var="saveUrl"/>
            <form:form modelAttribute="author"
                       method="post"
                       action="${saveUrl}"
                       cssClass="needs-validation"
                       novalidate="true">
                <form:hidden path="id"/>

                <div class="mb-3">
                    <label class="form-label">Name <span class="text-danger">*</span></label>
                    <form:input path="name" cssClass="form-control" required="true"/>
                    <form:errors path="name" cssClass="text-danger small"/>
                </div>

                <div class="mb-3">
                    <label class="form-label">Biography</label>
                    <form:textarea path="biography" rows="5" cssClass="form-control"/>
                </div>

                <div class="d-flex gap-2">
                    <button type="submit" class="btn btn-primary px-4">
                        <i class="fas fa-save"></i> Save Author
                    </button>
                    <c:url value="/authors" var="authorsUrl"/>
                    <a href="${authorsUrl}" class="btn btn-secondary">
                        <i class="fas fa-arrow-left"></i> Cancel
                    </a>
                </div>
            </form:form>
        </div>
    </div>
</t:layout>
