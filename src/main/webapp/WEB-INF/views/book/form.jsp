<%@ page contentType="text/html;charset=UTF-8" %>
<%@ taglib prefix="c" uri="http://java.sun.com/jsp/jstl/core" %>
<%@ taglib prefix="form" uri="http://www.springframework.org/tags/form" %>
<%@ taglib prefix="t" tagdir="/WEB-INF/tags/" %>

<t:layout>
    <h2 class="mb-4">
        <i class="fas fa-book"></i> 
        <c:choose>
            <c:when test="${book.id == null}">Add New Book</c:when>
            <c:otherwise>Edit Book</c:otherwise>
        </c:choose>
    </h2>

    <div class="card shadow">
        <div class="card-body">
            <c:url value="/books/save" var="saveUrl"/>
            <form:form modelAttribute="book"
                       method="post"
                       action="${saveUrl}"
                       cssClass="needs-validation"
                       novalidate="true">
                <form:hidden path="id"/>

                <div class="row g-3">
                    <div class="col-md-8">
                        <label class="form-label">Title <span class="text-danger">*</span></label>
                        <form:input path="title" cssClass="form-control" required="true"/>
                        <form:errors path="title" cssClass="text-danger small"/>
                    </div>

                    <div class="col-md-4">
                        <label class="form-label">ISBN <span class="text-danger">*</span></label>
                        <form:input path="isbn" cssClass="form-control" required="true"/>
                        <form:errors path="isbn" cssClass="text-danger small"/>
                    </div>

                    <div class="col-md-6">
                        <label class="form-label">Genre</label>
                        <form:input path="genre" cssClass="form-control"/>
                    </div>

                    <div class="col-md-6">
                        <label class="form-label">Authors <small>(Ctrl + click to select multiple)</small></label>
                        <form:select path="authors" multiple="true" cssClass="form-select" size="5">
                            <form:options items="${authors}" itemValue="id" itemLabel="name"/>
                        </form:select>
                    </div>
                </div>

                <hr class="my-4">

                <div class="d-flex gap-2">
                    <button type="submit" class="btn btn-primary px-4">
                        <i class="fas fa-save"></i> Save Book
                    </button>
                    <c:url value="/books" var="booksUrl"/>
                    <a href="${booksUrl}" class="btn btn-secondary">
                        <i class="fas fa-arrow-left"></i> Cancel
                    </a>
                </div>
            </form:form>
        </div>
    </div>
</t:layout>
