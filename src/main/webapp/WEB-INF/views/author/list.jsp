<%@ page contentType="text/html;charset=UTF-8" %>
<%@ taglib prefix="c" uri="http://java.sun.com/jsp/jstl/core" %>
<%@ taglib prefix="t" tagdir="/WEB-INF/tags/" %>

<t:layout>
    <div class="d-flex justify-content-between align-items-center mb-4">
        <h2><i class="fas fa-users"></i> Authors List</h2>
        <c:url value="/authors/new" var="newAuthorUrl"/>
        <a href="${newAuthorUrl}" class="btn btn-success">
            <i class="fas fa-plus"></i> Add New Author
        </a>
    </div>

    <c:if test="${empty authors}">
        <div class="alert alert-info text-center">
            No authors found. <c:url value="/authors/new" var="newAuthorUrl2"/><a href="${newAuthorUrl2}">Add the first one!</a>
        </div>
    </c:if>

    <c:if test="${not empty authors}">
        <div class="table-responsive">
            <table class="table table-hover table-striped">
                <thead class="table-primary">
                <tr>
                    <th>ID</th>
                    <th>Name</th>
                    <th>Books Written</th>
                    <th width="120">Actions</th>
                </tr>
                </thead>
                <tbody>
                <c:forEach var="author" items="${authors}">
                    <tr>
                        <td>${author.id}</td>
                        <td><strong>${author.name}</strong></td>
                        <td>${author.books.size()}</td>
                        <td>
                            <c:url value="/authors/edit/${author.id}" var="editUrl"/>
                            <c:url value="/authors/delete/${author.id}" var="deleteUrl"/>
                            <a href="${editUrl}" class="btn btn-sm btn-warning">
                                <i class="fas fa-edit"></i>
                            </a>
                            <a href="${deleteUrl}" class="btn btn-sm btn-danger"
                               onclick="return confirm('Delete this author?')">
                                <i class="fas fa-trash"></i>
                            </a>
                        </td>
                    </tr>
                </c:forEach>
                </tbody>
            </table>
        </div>
    </c:if>
</t:layout>
